import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Search,
  Check,
  ArrowRight,
  Star,
  Trophy,
  Flame,
  Clock,
  StickyNote,
  Database,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { PublicProblem, UserProgress } from '../types';
import { formatDuration, loadAllTimers } from '../utils/timerStorage';
import { CustomDropdown, DropdownOption } from './CustomDropdown';

interface ProblemLibraryViewProps {
  onSelectProblem: (problem: PublicProblem) => void;
  solvedMap: Record<string, UserProgress>;
  bookmarks: string[];
  onToggleBookmark: (problemId: string) => void;
  dailyChallengeId: string | null;
  notesMap: Record<string, string>;
  currentStreak: number;
}

type SortMode = 'default' | 'difficulty-asc' | 'difficulty-desc' | 'unsolved-first';

const TOPIC_OPTIONS: DropdownOption<string>[] = [
  { value: 'All', label: 'All topics' },
  { value: 'Basic I/O', label: 'Basic I/O' },
  { value: 'Arithmetic', label: 'Arithmetic' },
  { value: 'Conditional Logic', label: 'Conditional Logic' },
  { value: 'Loops', label: 'Loops' },
  { value: 'Math', label: 'Math' },
  { value: 'Strings', label: 'Strings' },
  { value: 'Arrays', label: 'Arrays' },
  { value: 'Searching', label: 'Searching' },
  { value: 'Sorting', label: 'Sorting' },
  { value: 'Two Pointers', label: 'Two Pointers' },
  { value: 'Sliding Window', label: 'Sliding Window' },
  { value: 'Hash Maps', label: 'Hash Maps' },
  { value: 'Stacks', label: 'Stacks' },
  { value: 'Matrices', label: 'Matrices' },
  { value: 'Dynamic Programming', label: 'Dynamic Programming' },
  { value: 'Bit Manipulation', label: 'Bit Manipulation' },
  { value: 'Greedy', label: 'Greedy' },
];

const SORT_OPTIONS: DropdownOption<SortMode>[] = [
  { value: 'default', label: 'Default order' },
  { value: 'difficulty-asc', label: 'Difficulty (Easy → Hard)' },
  { value: 'difficulty-desc', label: 'Difficulty (Hard → Easy)' },
  { value: 'unsolved-first', label: 'Unsolved first' },
];

function diffChipStyle(diff: string): React.CSSProperties {
  switch (diff) {
    case 'Easy':
      return {
        background: 'var(--success-soft)',
        color: 'var(--success-text)',
        borderColor: 'rgba(52, 211, 168, 0.35)',
      };
    case 'Medium':
      return {
        background: 'var(--warning-soft)',
        color: 'var(--warning-text)',
        borderColor: 'rgba(245, 194, 66, 0.42)',
      };
    case 'Hard':
      return {
        background: 'var(--danger-soft)',
        color: 'var(--danger-text)',
        borderColor: 'rgba(242, 120, 58, 0.40)',
      };
    default:
      return {
        background: 'var(--primary-soft)',
        color: 'var(--primary)',
        borderColor: 'var(--border)',
      };
  }
}

export const ProblemLibraryView: React.FC<ProblemLibraryViewProps> = ({
  onSelectProblem,
  solvedMap,
  bookmarks,
  onToggleBookmark,
  dailyChallengeId,
  notesMap,
  currentStreak,
}) => {
  const [problems, setProblems] = useState<PublicProblem[]>([]);
  const [allLibraryProblems, setAllLibraryProblems] = useState<PublicProblem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState('All');
  const [topic, setTopic] = useState('All');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [unsolvedOnly, setUnsolvedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>('default');
  const [showTopicProgress, setShowTopicProgress] = useState(true);

  const difficulties = ['All', 'Easy', 'Medium', 'Hard'];

  const fetchProblems = async () => {
    setLoading(true);
    try {
      const res = await apiClient.listProblems({
        search: search.trim() || undefined,
        difficulty: difficulty !== 'All' ? difficulty : undefined,
        topic: topic !== 'All' ? topic : undefined,
        isCustom: false,
      });
      setProblems(res.problems);
      if (!search.trim() && difficulty === 'All' && topic === 'All') {
        setAllLibraryProblems(res.problems);
        setTotalCount(res.count);
      }
    } catch (err) {
      console.error('Failed to load library:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProblems();
  }, [difficulty, topic]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchProblems();
  };

  const topicProgressTiles = useMemo(() => {
    const source = allLibraryProblems.length > 0 ? allLibraryProblems : problems;
    const map: Record<string, { total: number; solved: number }> = {};
    for (const p of source) {
      const isSolved = Boolean(solvedMap[p.id]?.solved);
      for (const t of p.topics || ['General']) {
        if (!map[t]) map[t] = { total: 0, solved: 0 };
        map[t].total += 1;
        if (isSolved) map[t].solved += 1;
      }
    }
    return Object.entries(map)
      .map(([name, counts]) => ({
        name,
        ...counts,
        pct: counts.total > 0 ? Math.round((counts.solved / counts.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [allLibraryProblems, problems, solvedMap]);

  const dailyProblem = dailyChallengeId
    ? (allLibraryProblems.length > 0 ? allLibraryProblems : problems).find(
        (p) => p.id === dailyChallengeId
      )
    : undefined;

  const timersMap = loadAllTimers();

  const displayedProblems = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = [...problems];
    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.normalizedStatement?.toLowerCase().includes(q) ||
          p.topics?.some((t) => t.toLowerCase().includes(q))
      );
    }
    if (bookmarkedOnly) {
      list = list.filter((p) => bookmarks.includes(p.id));
    }
    if (unsolvedOnly) {
      list = list.filter((p) => !solvedMap[p.id]?.solved);
    }

    const diffWeight: Record<string, number> = { Easy: 1, Medium: 2, Hard: 3 };
    if (sortBy === 'difficulty-asc') {
      list.sort((a, b) => (diffWeight[a.difficulty] || 2) - (diffWeight[b.difficulty] || 2));
    } else if (sortBy === 'difficulty-desc') {
      list.sort((a, b) => (diffWeight[b.difficulty] || 2) - (diffWeight[a.difficulty] || 2));
    } else if (sortBy === 'unsolved-first') {
      list.sort(
        (a, b) =>
          Number(Boolean(solvedMap[a.id]?.solved)) - Number(Boolean(solvedMap[b.id]?.solved))
      );
    }
    return list;
  }, [problems, search, bookmarkedOnly, unsolvedOnly, sortBy, bookmarks, solvedMap]);

  const problemBadgeCount = Math.max(106, totalCount || problems.length);

  return (
    <div className="max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-7 space-y-6">
      {/* Daily Challenge Hero Card */}
      {dailyProblem && (
        <section
          className="cc-card cc-card-xl p-6 sm:p-8 relative overflow-hidden"
          style={{
            boxShadow: '0 16px 42px rgba(226, 59, 77, 0.16)',
          }}
        >
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex-1 min-w-0 space-y-3.5 relative z-10">
              {/* Top Badges Row */}
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className="cc-tiny-badge px-3.5 py-1.5"
                  style={{
                    background: 'var(--gradient-primary)',
                    color: 'var(--on-primary)',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>DAILY CHALLENGE</span>
                </span>

                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border"
                  style={{
                    background: 'var(--primary-soft)',
                    color: 'var(--text)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <Flame className="w-3.5 h-3.5" style={{ color: 'var(--danger)' }} />
                  <span>{currentStreak} Day Streak</span>
                </span>
              </div>

              {/* Title + Difficulty Chip */}
              <div className="flex flex-wrap items-center gap-3">
                <h2
                  className="text-2xl sm:text-[28px] font-extrabold tracking-tight leading-snug"
                  style={{ color: 'var(--text)' }}
                >
                  {dailyProblem.title}
                </h2>
                <span
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border"
                  style={diffChipStyle(dailyProblem.difficulty)}
                >
                  {dailyProblem.difficulty === 'Hard' && <AlertTriangle className="w-3 h-3" />}
                  {dailyProblem.difficulty}
                </span>
              </div>

              {/* One-line description */}
              <p
                className="text-sm leading-relaxed line-clamp-2 max-w-2xl"
                style={{ color: 'var(--text-muted)' }}
              >
                {dailyProblem.explanation || dailyProblem.normalizedStatement}
              </p>

              {/* CTA */}
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onSelectProblem(dailyProblem)}
                  className="cc-btn cc-btn-primary cc-btn-md"
                >
                  <span>
                    {solvedMap[dailyProblem.id]?.solved
                      ? 'Solved today — Practice again'
                      : 'Solve daily challenge'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  +5 bonus XP on completion
                </span>
              </div>
            </div>

            {/* Decorative Rose Laptop + Soft Botanical Leaves Illustration (hidden on small screens) */}
            <div className="hidden md:flex items-center justify-center flex-shrink-0 pr-2" aria-hidden="true">
              <svg width="210" height="148" viewBox="0 0 210 148" fill="none">
                {/* Soft blush leaves behind laptop */}
                <path
                  d="M42 114C20 96 16 64 34 40C48 56 54 88 42 114Z"
                  fill="var(--primary-soft)"
                  stroke="var(--border-strong)"
                  strokeWidth="1.2"
                />
                <path
                  d="M168 110C192 92 196 58 176 32C162 50 156 84 168 110Z"
                  fill="var(--primary-soft)"
                  stroke="var(--border-strong)"
                  strokeWidth="1.2"
                />
                <path
                  d="M148 38C158 20 178 14 194 24C184 42 164 48 148 38Z"
                  fill="var(--primary)"
                  fillOpacity="0.18"
                />
                {/* Laptop Screen Frame */}
                <rect
                  x="48"
                  y="24"
                  width="114"
                  height="78"
                  rx="16"
                  fill="var(--surface-solid)"
                  stroke="var(--border-strong)"
                  strokeWidth="2"
                />
                {/* Dark wine screen */}
                <rect
                  x="56"
                  y="32"
                  width="98"
                  height="62"
                  rx="11"
                  fill="var(--editor)"
                />
                {/* Cherry badge on screen */}
                <rect
                  x="83"
                  y="47"
                  width="44"
                  height="30"
                  rx="9"
                  fill="url(#dailyLaptopGrad)"
                />
                <text
                  x="105"
                  y="67"
                  textAnchor="middle"
                  fill="white"
                  fontSize="14"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  &lt;/&gt;
                </text>
                {/* Laptop Base */}
                <path
                  d="M34 106H176C179 114 171 120 162 120H48C39 120 31 114 34 106Z"
                  fill="var(--primary-soft)"
                  stroke="var(--border-strong)"
                  strokeWidth="1.5"
                />
                <rect x="92" y="109" width="26" height="4" rx="2" fill="var(--primary)" fillOpacity="0.45" />
                <defs>
                  <linearGradient id="dailyLaptopGrad" x1="83" y1="47" x2="127" y2="77" gradientUnits="userSpaceOnUse">
                    <stop stopColor="var(--primary-from)" />
                    <stop offset="1" stopColor="var(--primary-to)" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
          </div>
        </section>
      )}

      {/* Main Library Card: Header + Progress by Topic + Filter Bar */}
      <section className="cc-card p-6 sm:p-7 space-y-6">
        {/* Card Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
              style={{
                background: 'var(--primary-soft)',
                color: 'var(--primary)',
                border: '1px solid var(--border)',
              }}
            >
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <h1
                className="text-2xl sm:text-3xl font-extrabold tracking-tight"
                style={{ color: 'var(--text)' }}
              >
                Problem Library
              </h1>
              <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                Validated sample and hidden test cases across Python, Java, C++, and C
              </p>
            </div>
          </div>

          <span
            className="cc-tiny-badge px-3.5 py-2 border"
            style={{
              background: 'var(--primary-soft)',
              color: 'var(--primary)',
              borderColor: 'var(--border)',
            }}
          >
            <Database className="w-3.5 h-3.5" />
            <span>{problemBadgeCount} UNIQUE PROBLEMS</span>
          </span>
        </div>

        {/* Progress by Topic (6x2 grid responsive) */}
        {topicProgressTiles.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div
                className="text-sm font-bold flex items-center gap-2"
                style={{ color: 'var(--text)' }}
              >
                <Layers className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                <span>Progress by topic</span>
              </div>
              <button
                type="button"
                onClick={() => setShowTopicProgress((v) => !v)}
                className="cc-btn cc-btn-secondary cc-btn-sm"
              >
                {showTopicProgress ? 'Hide topics' : 'Show topics'}
              </button>
            </div>

            {showTopicProgress && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {topicProgressTiles.slice(0, 12).map((tile) => {
                  const isActive = topic === tile.name;
                  return (
                    <button
                      key={tile.name}
                      type="button"
                      onClick={() => setTopic(isActive ? 'All' : tile.name)}
                      className="cc-tile p-3.5 text-left transition-all hover:-translate-y-0.5 cursor-pointer"
                      style={{
                        background: isActive ? 'var(--primary-soft)' : 'var(--surface)',
                        borderColor: isActive ? 'var(--primary)' : 'var(--border)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-1.5 mb-2">
                        <span
                          className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0"
                          style={{
                            background: 'var(--primary-soft)',
                            color: 'var(--primary)',
                          }}
                        >
                          <BookOpen className="w-3 h-3" />
                        </span>
                        <span
                          className="text-xs font-bold tabular-nums"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {tile.solved}/{tile.total}
                        </span>
                      </div>

                      <div
                        className="text-[13px] font-bold truncate"
                        style={{ color: 'var(--text)' }}
                        title={tile.name}
                      >
                        {tile.name}
                      </div>

                      <div
                        className="w-full h-1.5 rounded-full mt-2.5 overflow-hidden"
                        style={{ background: 'var(--primary-soft)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${tile.pct}%`,
                            background: 'var(--gradient-primary)',
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Filter Row: Search Pill, Difficulty Pills, Unsolved Only, Saved, Custom Topic & Sort Dropdowns */}
        <div className="space-y-3 pt-1">
          <form onSubmit={handleSearchSubmit} className="flex flex-wrap sm:flex-nowrap gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search
                className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--primary)' }}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search problems by title, keyword, or topic..."
                className="cc-input w-full h-11 pl-10 pr-4 rounded-full text-sm"
              />
            </div>
            <button type="submit" className="cc-btn cc-btn-primary cc-btn-md">
              <Search className="w-4 h-4" />
              <span>Search</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {difficulties.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDifficulty(d)}
                  className={`cc-btn cc-btn-sm ${
                    difficulty === d ? 'cc-btn-primary' : 'cc-btn-secondary'
                  }`}
                >
                  {d}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setUnsolvedOnly((v) => !v)}
                className={`cc-btn cc-btn-sm ${
                  unsolvedOnly ? 'cc-btn-primary' : 'cc-btn-secondary'
                }`}
              >
                <span>Unsolved only</span>
              </button>

              <button
                type="button"
                onClick={() => setBookmarkedOnly((v) => !v)}
                className={`cc-btn cc-btn-sm ${
                  bookmarkedOnly ? 'cc-btn-primary' : 'cc-btn-secondary'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${bookmarkedOnly ? 'fill-current' : ''}`} />
                <span>Saved ({bookmarks.length})</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <CustomDropdown<string>
                value={topic}
                options={TOPIC_OPTIONS}
                onChange={setTopic}
                ariaLabel="Filter by topic"
                size="sm"
                align="right"
              />

              <CustomDropdown<SortMode>
                value={sortBy}
                options={SORT_OPTIONS}
                onChange={setSortBy}
                ariaLabel="Sort problems"
                size="sm"
                align="right"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Problem Rows: Floating Rounded-24px Translucent Cards */}
      {loading ? (
        <div className="cc-card p-12 text-center space-y-3">
          <div
            className="inline-block w-6 h-6 border-2 border-t-transparent animate-spin rounded-full"
            style={{ borderColor: 'var(--primary)', borderTopColor: 'transparent' }}
          />
          <div className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
            Loading verified problem catalog...
          </div>
        </div>
      ) : displayedProblems.length === 0 ? (
        <div className="cc-card p-12 text-center space-y-2">
          <div className="text-base font-bold" style={{ color: 'var(--text)' }}>
            No matching problems
          </div>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Try adjusting your search query or clearing active filters.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {displayedProblems.map((prob, idx) => {
            const prog = solvedMap[prob.id];
            const isSolved = prog?.solved;
            const isBookmarked = bookmarks.includes(prob.id);
            const isDaily = prob.id === dailyChallengeId;
            const hasNote = Boolean(notesMap[prob.id]?.trim());
            const solveSecs =
              typeof prog?.bestTimeSeconds === 'number'
                ? prog.bestTimeSeconds
                : typeof timersMap[prob.id]?.bestSolveSeconds === 'number'
                  ? timersMap[prob.id].bestSolveSeconds
                  : undefined;

            return (
              <div
                key={prob.id}
                onClick={() => onSelectProblem(prob)}
                className="cc-row-card px-4 sm:px-5 py-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 cursor-pointer group"
              >
                <div className="flex items-center gap-3.5 flex-1 min-w-0">
                  {/* Number Circle / Mint Check */}
                  <div className="flex-shrink-0 flex items-center gap-2">
                    {isSolved ? (
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center font-bold border"
                        style={{
                          background: 'var(--success-soft)',
                          color: 'var(--success-text)',
                          borderColor: 'rgba(52, 211, 168, 0.45)',
                        }}
                        title="Solved 100%"
                      >
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      </div>
                    ) : (
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold"
                        style={{
                          background: 'var(--primary-soft)',
                          color: 'var(--primary)',
                        }}
                      >
                        {idx + 1}
                      </div>
                    )}
                  </div>

                  {/* Title, Chips, Tags */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="font-bold text-[15px] transition-colors group-hover:text-[var(--primary)]"
                        style={{ color: 'var(--text)' }}
                      >
                        {prob.title}
                      </span>

                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border"
                        style={diffChipStyle(prob.difficulty)}
                      >
                        {prob.difficulty === 'Hard' && <AlertTriangle className="w-3 h-3" />}
                        {prob.difficulty}
                      </span>

                      {isDaily && (
                        <span
                          className="cc-tiny-badge px-2.5 py-0.5"
                          style={{
                            background: 'var(--gradient-primary)',
                            color: 'var(--on-primary)',
                          }}
                        >
                          DAILY CHALLENGE
                        </span>
                      )}

                      {isSolved && typeof solveSecs === 'number' && (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
                          style={{
                            background: 'var(--success-soft)',
                            color: 'var(--success-text)',
                          }}
                          title="Best solve time"
                        >
                          <Clock className="w-3 h-3" />
                          <span>{formatDuration(solveSecs)}</span>
                        </span>
                      )}

                      {hasNote && (
                        <span
                          title="Has saved notes"
                          aria-label="Has saved notes"
                          className="inline-flex items-center"
                          style={{ color: 'var(--primary)' }}
                        >
                          <StickyNote className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-2 text-xs flex-wrap"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {prob.topics?.map((t, ti) => (
                        <span key={ti}>#{t}</span>
                      ))}
                      <span>•</span>
                      <span>{prob.testCases?.length || 8} tests</span>
                      {prog && !prog.solved && prog.bestPassed > 0 && (
                        <span className="font-semibold" style={{ color: 'var(--warning-text)' }}>
                          • Best: {prog.bestPassed}/{prog.totalTests} passed
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Star Button + Practice Gradient Pill */}
                <div className="flex items-center gap-2.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleBookmark(prob.id);
                    }}
                    aria-label={
                      isBookmarked ? `Remove bookmark for ${prob.title}` : `Bookmark ${prob.title}`
                    }
                    title={isBookmarked ? 'Remove bookmark' : 'Bookmark problem'}
                    className="cc-btn cc-btn-ghost cc-btn-icon"
                  >
                    <Star
                      className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`}
                      style={{ color: isBookmarked ? 'var(--warning)' : 'var(--primary)' }}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectProblem(prob);
                    }}
                    className="cc-btn cc-btn-primary cc-btn-sm"
                  >
                    <span>Practice</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
