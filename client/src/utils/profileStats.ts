import { Difficulty, Language, PublicProblem, SolveEvent, UserProfile, UserProgress } from '../types';
import { loadAllTimers } from './timerStorage';

export const PROFILE_STORAGE_KEY = 'codecase_user_profile_v1';

export type RankTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond';

export interface RankTierRule {
  tier: RankTier;
  minXp: number;
  maxXp: number | null;
  accent: string;
  badgeBg: string;
  badgeText: string;
}

export const RANK_RULES: RankTierRule[] = [
  {
    tier: 'Bronze',
    minXp: 0,
    maxXp: 99,
    accent: '#D97B48',
    badgeBg: 'bg-[var(--primary-soft)] border-[var(--border)]',
    badgeText: 'text-[var(--primary)]',
  },
  {
    tier: 'Silver',
    minXp: 100,
    maxXp: 299,
    accent: '#C9A3AB',
    badgeBg: 'bg-[var(--primary-soft)] border-[var(--border)]',
    badgeText: 'text-[var(--text)]',
  },
  {
    tier: 'Gold',
    minXp: 300,
    maxXp: 699,
    accent: '#F5C242',
    badgeBg: 'bg-[var(--warning-soft)] border-[var(--border)]',
    badgeText: 'text-[var(--warning-text)]',
  },
  {
    tier: 'Platinum',
    minXp: 700,
    maxXp: 1299,
    accent: '#34D3A8',
    badgeBg: 'bg-[var(--success-soft)] border-[var(--border)]',
    badgeText: 'text-[var(--success-text)]',
  },
  {
    tier: 'Diamond',
    minXp: 1300,
    maxXp: null,
    accent: '#E23B4D',
    badgeBg: 'bg-[var(--primary-soft)] border-[var(--primary)]',
    badgeText: 'text-[var(--primary)]',
  },
];

export function getXpForDifficulty(difficulty: Difficulty): number {
  switch (difficulty) {
    case 'Easy':
      return 10;
    case 'Medium':
      return 25;
    case 'Hard':
      return 50;
    default:
      return 10;
  }
}

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyChallengeProblemId(problems: PublicProblem[]): string | null {
  if (!problems || problems.length === 0) return null;
  const today = getTodayKey();
  let hash = 0;
  for (let i = 0; i < today.length; i++) {
    hash = (hash * 31 + today.charCodeAt(i)) >>> 0;
  }
  const libraryOnly = problems.filter((p) => !p.isCustom);
  const pool = libraryOnly.length > 0 ? libraryOnly : problems;
  return pool[hash % pool.length]?.id ?? null;
}

export function createDefaultProfile(): UserProfile {
  return {
    displayName: 'Coder',
    usernameOrEmail: 'coder@codeandcase.dev',
    avatarDataUrl: null,
    memberSince: new Date().toISOString().slice(0, 10),
    dailyGoal: 3,
    solveHistory: [],
    bookmarks: [],
  };
}

export function loadLocalProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw);
    return {
      ...createDefaultProfile(),
      ...parsed,
      solveHistory: Array.isArray(parsed.solveHistory) ? parsed.solveHistory : [],
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
    };
  } catch {
    return createDefaultProfile();
  }
}

export function saveLocalProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Merge backend solved progress records with local solveHistory so XP, streaks,
 * and stats stay accurate even for problems solved before profile tracking existed.
 */
export function buildMergedSolveHistory(
  profile: UserProfile,
  progressMap: Record<string, UserProgress>,
  problemsById: Map<string, PublicProblem>
): SolveEvent[] {
  const byId = new Map<string, SolveEvent>();
  for (const ev of profile.solveHistory) {
    byId.set(ev.problemId, ev);
  }

  for (const [problemId, prog] of Object.entries(progressMap)) {
    if (!prog.solved) continue;
    if (!byId.has(problemId)) {
      const prob = problemsById.get(problemId);
      byId.set(problemId, {
        problemId,
        title: prob?.title || problemId,
        difficulty: prob?.difficulty || 'Easy',
        topics: prob?.topics || ['General'],
        language: (prog.lastLanguage as Language) || 'python',
        solvedAt: prog.solvedAt || prog.lastAttemptAt || new Date().toISOString(),
        isDailyChallenge: false,
      });
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.solvedAt).getTime() - new Date(a.solvedAt).getTime()
  );
}

export interface ComputedStats {
  totalSolved: number;
  xp: number;
  rankRule: RankTierRule;
  nextRankRule: RankTierRule | null;
  xpToNextRank: number;
  rankProgressPct: number;
  leaderboardPosition: number;
  todaySolved: number;
  currentStreak: number;
  longestStreak: number;
  last7Days: { date: string; label: string; count: number }[];
  heatmapWeeks: { date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }[][];
  byDifficulty: Record<Difficulty, number>;
  topicStats: { topic: string; count: number }[];
  favouriteLanguage: string | null;
  recentSolved: SolveEvent[];
  averageSolveSeconds: number | null;
  fastestSolveSeconds: number | null;
}

export function computeProfileStats(
  profile: UserProfile,
  progressMap: Record<string, UserProgress>,
  allProblems: PublicProblem[]
): ComputedStats {
  const problemsById = new Map<string, PublicProblem>();
  for (const p of allProblems) {
    problemsById.set(p.id, p);
  }

  const history = buildMergedSolveHistory(profile, progressMap, problemsById);
  const totalSolved = history.length;

  let xp = 0;
  const byDifficulty: Record<Difficulty, number> = { Easy: 0, Medium: 0, Hard: 0 };
  const topicCounts: Record<string, number> = {};
  const langCounts: Record<string, number> = {};
  const countsByDay: Record<string, number> = {};

  for (const ev of history) {
    const diff: Difficulty = ev.difficulty || 'Easy';
    byDifficulty[diff] = (byDifficulty[diff] || 0) + 1;
    xp += getXpForDifficulty(diff) + (ev.isDailyChallenge ? 5 : 0);

    for (const t of ev.topics || []) {
      topicCounts[t] = (topicCounts[t] || 0) + 1;
    }

    const lang = ev.language || 'python';
    langCounts[lang] = (langCounts[lang] || 0) + 1;

    const dayKey = ev.solvedAt ? ev.solvedAt.slice(0, 10) : getTodayKey();
    countsByDay[dayKey] = (countsByDay[dayKey] || 0) + 1;
  }

  // Compute streaks from active solve dates
  const activeDates = Object.keys(countsByDay).sort();
  let longestStreak = 0;
  let running = 0;
  let prevTime: number | null = null;

  for (const d of activeDates) {
    const t = new Date(`${d}T00:00:00Z`).getTime();
    if (prevTime !== null && Math.round((t - prevTime) / 86400000) === 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    prevTime = t;
  }

  // Current streak: count backwards from today (or yesterday if not solved today yet)
  let currentStreak = 0;
  const todayStr = getTodayKey();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayStr = getTodayKey(yesterdayDate);

  let cursorDate: Date | null = null;
  if (countsByDay[todayStr]) {
    cursorDate = new Date();
  } else if (countsByDay[yesterdayStr]) {
    cursorDate = yesterdayDate;
  }

  if (cursorDate) {
    while (true) {
      const k = getTodayKey(cursorDate);
      if (countsByDay[k]) {
        currentStreak += 1;
        cursorDate.setDate(cursorDate.getDate() - 1);
      } else {
        break;
      }
    }
  }

  // Streak bonus into rank tier awareness
  const effectiveXp = xp;
  let rankIdx = 0;
  for (let i = 0; i < RANK_RULES.length; i++) {
    if (effectiveXp >= RANK_RULES[i].minXp) rankIdx = i;
  }
  const rankRule = RANK_RULES[rankIdx];
  const nextRankRule = rankIdx < RANK_RULES.length - 1 ? RANK_RULES[rankIdx + 1] : null;
  const xpToNextRank = nextRankRule ? Math.max(0, nextRankRule.minXp - effectiveXp) : 0;

  let rankProgressPct = 100;
  if (nextRankRule) {
    const span = nextRankRule.minXp - rankRule.minXp;
    rankProgressPct = Math.min(100, Math.max(0, Math.round(((effectiveXp - rankRule.minXp) / span) * 100)));
  }

  const leaderboardPosition = Math.max(1, 2500 - effectiveXp * 2 - currentStreak * 15);
  const todaySolved = countsByDay[todayStr] || 0;

  // Last 7 days row
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const last7Days: { date: string; label: string; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = getTodayKey(d);
    last7Days.push({
      date: key,
      label: dayNames[d.getDay()],
      count: countsByDay[key] || 0,
    });
  }

  // 12-week heatmap (12 columns x 7 days)
  const heatmapWeeks: { date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }[][] = [];
  const totalDays = 84;
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - (totalDays - 1));
  // Align back to Sunday for clean columns
  const dayOfWeek = startDate.getDay();
  startDate.setDate(startDate.getDate() - dayOfWeek);

  const cursor = new Date(startDate);
  for (let w = 0; w < 12; w++) {
    const col: { date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }[] = [];
    for (let d = 0; d < 7; d++) {
      const key = getTodayKey(cursor);
      const count = countsByDay[key] || 0;
      const level: 0 | 1 | 2 | 3 | 4 =
        count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4;
      col.push({ date: key, count, level });
      cursor.setDate(cursor.getDate() + 1);
    }
    heatmapWeeks.push(col);
  }

  const topicStats = Object.entries(topicCounts)
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count);

  const favEntry = Object.entries(langCounts).sort((a, b) => b[1] - a[1])[0];
  const langLabelMap: Record<string, string> = {
    python: 'Python 3',
    java: 'Java 26',
    cpp: 'C++ 17',
    c: 'C (Clang)',
  };
  const favouriteLanguage = favEntry ? langLabelMap[favEntry[0]] || favEntry[0] : null;

  const timersMap = loadAllTimers();
  const solveTimes: number[] = [];
  for (const ev of history) {
    const prog = progressMap[ev.problemId];
    const t =
      typeof prog?.bestTimeSeconds === 'number'
        ? prog.bestTimeSeconds
        : typeof ev.solveTimeSeconds === 'number'
          ? ev.solveTimeSeconds
          : typeof timersMap[ev.problemId]?.bestSolveSeconds === 'number'
            ? timersMap[ev.problemId].bestSolveSeconds
            : undefined;
    if (typeof t === 'number' && t >= 0) {
      solveTimes.push(t);
    }
  }
  const averageSolveSeconds =
    solveTimes.length > 0
      ? Math.round(solveTimes.reduce((a, b) => a + b, 0) / solveTimes.length)
      : null;
  const fastestSolveSeconds = solveTimes.length > 0 ? Math.min(...solveTimes) : null;

  return {
    totalSolved,
    xp: effectiveXp,
    rankRule,
    nextRankRule,
    xpToNextRank,
    rankProgressPct,
    leaderboardPosition,
    todaySolved,
    currentStreak,
    longestStreak,
    last7Days,
    heatmapWeeks,
    byDifficulty,
    topicStats,
    favouriteLanguage,
    recentSolved: history.slice(0, 5),
    averageSolveSeconds,
    fastestSolveSeconds,
  };
}
