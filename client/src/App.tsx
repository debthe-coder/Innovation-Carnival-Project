import React, { useEffect, useMemo, useState } from 'react';
import { apiClient } from './api/client';
import {
  Language,
  NavTab,
  PublicProblem,
  ThemeMode,
  UserProfile,
  UserProgress,
} from './types';
import { Navbar } from './components/Navbar';
import { AddProblemView } from './components/AddProblemView';
import { PracticeView } from './components/PracticeView';
import { ProblemLibraryView } from './components/ProblemLibraryView';
import { MyProblemsView } from './components/MyProblemsView';
import { SettingsModal } from './components/SettingsModal';
import { ProfileDrawer } from './components/ProfileDrawer';
import { GradientBackground } from '@/components/ui/dark-gradient-background';
import {
  computeProfileStats,
  getDailyChallengeProblemId,
  getInitials,
  loadLocalProfile,
  saveLocalProfile,
} from './utils/profileStats';
import { clearAllTimers, loadAllLocalNotes } from './utils/timerStorage';

const PROBLEM_LANGS_KEY = 'codecase_problem_langs_v1';

function loadProblemLanguages(): Record<string, Language> {
  try {
    const raw = localStorage.getItem(PROBLEM_LANGS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveProblemLanguage(problemId: string, lang: Language): void {
  try {
    const map = loadProblemLanguages();
    map[problemId] = lang;
    localStorage.setItem(PROBLEM_LANGS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('practice');
  const [currentProblem, setCurrentProblem] = useState<PublicProblem | null>(null);
  const [allProblems, setAllProblems] = useState<PublicProblem[]>([]);
  const [selectedLanguage, setSelectedLanguage] = useState<Language>(
    () => (localStorage.getItem('codecase_selected_lang') as Language) || 'python'
  );
  const [progressMap, setProgressMap] = useState<Record<string, UserProgress>>({});
  const [totalLibraryCount, setTotalLibraryCount] = useState(106);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState(
    () => localStorage.getItem('codecase_gemini_api_key') || ''
  );
  const [theme, setTheme] = useState<ThemeMode>(
    () => (localStorage.getItem('codecase_theme') as ThemeMode) || 'light'
  );
  const [profile, setProfile] = useState<UserProfile>(() => loadLocalProfile());
  const [notesMap, setNotesMap] = useState<Record<string, string>>(() => loadAllLocalNotes());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('codecase_theme', theme);
  }, [theme]);

  const handleLanguageChange = (lang: Language) => {
    setSelectedLanguage(lang);
    localStorage.setItem('codecase_selected_lang', lang);
    if (currentProblem?.id) {
      saveProblemLanguage(currentProblem.id, lang);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [progRes, libRes, customRes, serverProfile, serverNotes] = await Promise.all([
          apiClient.getAllProgress(),
          apiClient.listProblems({ isCustom: false }),
          apiClient.listProblems({ isCustom: true }),
          apiClient.getProfile(),
          apiClient.getAllNotes().catch(() => ({})),
        ]);

        if (!active) return;

        setProgressMap(progRes);
        setTotalLibraryCount(libRes.count || 106);
        const combined = [...libRes.problems, ...customRes.problems];
        setAllProblems(combined);
        setNotesMap({ ...loadAllLocalNotes(), ...serverNotes });

        if (serverProfile) {
          const merged: UserProfile = {
            ...loadLocalProfile(),
            ...serverProfile,
            solveHistory: serverProfile.solveHistory?.length
              ? serverProfile.solveHistory
              : loadLocalProfile().solveHistory,
            bookmarks: serverProfile.bookmarks?.length
              ? serverProfile.bookmarks
              : loadLocalProfile().bookmarks,
          };
          setProfile(merged);
          saveLocalProfile(merged);
        }

        const lastId = localStorage.getItem('codecase_last_problem_id');
        let chosen: PublicProblem | null = null;
        if (lastId) {
          try {
            chosen = await apiClient.getProblem(lastId);
          } catch {
            chosen = null;
          }
        }
        if (!chosen && libRes.problems.length > 0) {
          chosen = libRes.problems[0];
        }
        if (chosen) {
          setCurrentProblem(chosen);
          const perProblem = loadProblemLanguages()[chosen.id];
          if (perProblem) setSelectedLanguage(perProblem);
        }
      } catch (err) {
        console.error('Initialization error:', err);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const dailyChallengeId = useMemo(
    () => getDailyChallengeProblemId(allProblems),
    [allProblems]
  );

  const stats = useMemo(
    () => computeProfileStats(profile, progressMap, allProblems),
    [profile, progressMap, allProblems]
  );

  const updateProfile = (next: UserProfile) => {
    setProfile(next);
    saveLocalProfile(next);
    apiClient.saveProfile(next).catch(() => {});
  };

  const handleSelectProblem = (problem: PublicProblem) => {
    setCurrentProblem(problem);
    localStorage.setItem('codecase_last_problem_id', problem.id);
    const savedLang = loadProblemLanguages()[problem.id];
    if (savedLang) {
      setSelectedLanguage(savedLang);
      localStorage.setItem('codecase_selected_lang', savedLang);
    }
    setActiveTab('practice');
  };

  const handlePracticeById = async (problemId: string) => {
    const found = allProblems.find((p) => p.id === problemId);
    if (found) {
      handleSelectProblem(found);
      return;
    }
    try {
      const fetched = await apiClient.getProblem(problemId);
      handleSelectProblem(fetched);
    } catch {
      // ignore if deleted
    }
  };

  const handleProblemCreated = (problem: PublicProblem) => {
    setAllProblems((prev) => [problem, ...prev.filter((p) => p.id !== problem.id)]);
    setCurrentProblem(problem);
    localStorage.setItem('codecase_last_problem_id', problem.id);
    setActiveTab('practice');
  };

  const handleProblemUpdated = (updated: PublicProblem) => {
    setCurrentProblem(updated);
    setAllProblems((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handleProblemSolved = (
    problem: PublicProblem,
    lang: Language,
    solveTimeSeconds: number
  ) => {
    const now = new Date().toISOString();
    setProgressMap((prev) => {
      const existing = prev[problem.id];
      const prevBest = existing?.bestTimeSeconds;
      const bestTime =
        typeof prevBest === 'number' && prevBest > 0
          ? Math.min(prevBest, solveTimeSeconds)
          : solveTimeSeconds;
      return {
        ...prev,
        [problem.id]: {
          problemId: problem.id,
          solved: true,
          lastLanguage: lang,
          bestPassed: problem.testCases?.length || existing?.bestPassed || 1,
          totalTests: problem.testCases?.length || existing?.totalTests || 1,
          lastAttemptAt: now,
          solvedAt: existing?.solvedAt || now,
          bestTimeSeconds: bestTime,
          lastSolveSeconds: solveTimeSeconds,
        },
      };
    });

    const alreadyInHistory = profile.solveHistory.some((ev) => ev.problemId === problem.id);
    if (!alreadyInHistory) {
      const nextProfile: UserProfile = {
        ...profile,
        solveHistory: [
          {
            problemId: problem.id,
            title: problem.title,
            difficulty: problem.difficulty,
            topics: problem.topics || ['General'],
            language: lang,
            solvedAt: now,
            isDailyChallenge: problem.id === dailyChallengeId,
            solveTimeSeconds,
          },
          ...profile.solveHistory,
        ],
      };
      updateProfile(nextProfile);
    } else {
      const nextProfile: UserProfile = {
        ...profile,
        solveHistory: profile.solveHistory.map((ev) =>
          ev.problemId === problem.id
            ? {
                ...ev,
                solveTimeSeconds:
                  typeof ev.solveTimeSeconds === 'number'
                    ? Math.min(ev.solveTimeSeconds, solveTimeSeconds)
                    : solveTimeSeconds,
              }
            : ev
        ),
      };
      updateProfile(nextProfile);
    }
  };

  const handleToggleBookmark = (problemId: string) => {
    const exists = profile.bookmarks.includes(problemId);
    const nextBookmarks = exists
      ? profile.bookmarks.filter((id) => id !== problemId)
      : [...profile.bookmarks, problemId];
    updateProfile({ ...profile, bookmarks: nextBookmarks });
  };

  const handleResetProgress = async () => {
    await apiClient.resetProgress();
    clearAllTimers();
    setProgressMap({});
    updateProfile({
      ...profile,
      solveHistory: [],
    });
  };

  const handleNoteChanged = (problemId: string, hasNote: boolean) => {
    const localNotes = loadAllLocalNotes();
    setNotesMap((prev) => {
      const next = { ...prev, ...localNotes };
      if (!hasNote) {
        delete next[problemId];
      }
      return next;
    });
  };

  const handleExportUserData = () => {
    const mergedNotes = { ...loadAllLocalNotes(), ...notesMap };
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Code&Case',
      profile,
      stats: {
        xp: stats.xp,
        rank: stats.rankRule.tier,
        totalSolved: stats.totalSolved,
        currentStreak: stats.currentStreak,
        longestStreak: stats.longestStreak,
      },
      progress: progressMap,
      notes: mergedNotes,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codeandcase-profile-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const userInitial = getInitials(profile.displayName || 'Coder').slice(0, 1);

  return (
    <GradientBackground>
      <div className="min-h-screen flex flex-col" style={{ color: 'var(--text)' }}>
        <Navbar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          selectedLanguage={selectedLanguage}
          setSelectedLanguage={handleLanguageChange}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenProfile={() => setProfileOpen(true)}
          solvedCount={stats.totalSolved}
          totalProblems={totalLibraryCount}
          userInitial={userInitial}
          userDisplayName={profile.displayName}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        />

        <main className="flex-1 flex flex-col">
          {loading ? (
            <div className="flex-1 flex items-center justify-center p-12">
              <div className="cc-card p-8 text-center space-y-3">
                <div
                  className="inline-block w-8 h-8 border-4 border-t-transparent animate-spin rounded-full"
                  style={{ borderColor: 'var(--primary)', borderTopColor: 'transparent' }}
                />
                <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                  Initializing Code&amp;Case workspace...
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Connecting to sandboxed execution environment
                </div>
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'add' && (
                <AddProblemView
                  onProblemCreated={handleProblemCreated}
                  onOpenExistingProblem={handleSelectProblem}
                  existingCustomProblems={allProblems.filter((p) => p.isCustom)}
                  geminiApiKey={geminiApiKey}
                />
              )}

              {activeTab === 'practice' && currentProblem && (
                <PracticeView
                  problem={currentProblem}
                  selectedLanguage={selectedLanguage}
                  geminiApiKey={geminiApiKey}
                  onNewProblemClick={() => setActiveTab('add')}
                  onProblemUpdated={handleProblemUpdated}
                  onProblemSolved={handleProblemSolved}
                  isBookmarked={profile.bookmarks.includes(currentProblem.id)}
                  onToggleBookmark={handleToggleBookmark}
                  isDailyChallenge={currentProblem.id === dailyChallengeId}
                  onNoteChanged={handleNoteChanged}
                  theme={theme}
                />
              )}

              {activeTab === 'library' && (
                <ProblemLibraryView
                  onSelectProblem={handleSelectProblem}
                  solvedMap={progressMap}
                  bookmarks={profile.bookmarks}
                  onToggleBookmark={handleToggleBookmark}
                  dailyChallengeId={dailyChallengeId}
                  notesMap={notesMap}
                  currentStreak={stats.currentStreak}
                />
              )}

              {activeTab === 'my-problems' && (
                <MyProblemsView
                  onSelectProblem={handleSelectProblem}
                  onAddNewClick={() => setActiveTab('add')}
                  solvedMap={progressMap}
                  bookmarks={profile.bookmarks}
                  onToggleBookmark={handleToggleBookmark}
                  notesMap={notesMap}
                  onCustomProblemsChanged={(customList) =>
                    setAllProblems((prev) => [
                      ...prev.filter((p) => !p.isCustom),
                      ...customList,
                    ])
                  }
                />
              )}
            </>
          )}
        </main>

        <SettingsModal
          isOpen={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          geminiApiKey={geminiApiKey}
          setGeminiApiKey={setGeminiApiKey}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        />

        <ProfileDrawer
          isOpen={profileOpen}
          onClose={() => setProfileOpen(false)}
          profile={profile}
          onUpdateProfile={updateProfile}
          progressMap={progressMap}
          allProblems={allProblems}
          onPracticeProblem={handlePracticeById}
          onResetProgress={handleResetProgress}
          onExportData={handleExportUserData}
        />
      </div>
    </GradientBackground>
  );
}
export default App;
