import React, { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  RotateCcw,
  Trash2,
  Play,
  FlaskConical,
  KeyRound,
  Lock,
  CheckSquare,
  Code2,
  AlertTriangle,
  Check,
  GripHorizontal,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { ExecutionResult, Language, PublicProblem, TestSuiteResult, ThemeMode } from '../types';
import { CodeEditor } from './CodeEditor';
import { TestResultsPanel } from './TestResultsPanel';
import { CustomRunPanel } from './CustomRunPanel';
import { SolutionModal } from './SolutionModal';
import { ProblemPanel } from './ProblemPanel';
import { EditProblemModal } from './EditProblemModal';
import { ProblemTimer, ProblemTimerHandle } from './ProblemTimer';
import { getLocalDraft, saveLocalDraft } from '../utils/timerStorage';

const LANG_DISPLAY: Record<Language, string> = {
  python: 'Python 3',
  java: 'Java 26',
  cpp: 'C++ 17',
  c: 'C (Clang)',
};

interface EditorWorkspaceProps {
  problem: PublicProblem;
  selectedLanguage: Language;
  geminiApiKey?: string;
  onProblemSolved: (problem: PublicProblem, language: Language, solveTimeSeconds: number) => void;
  theme: ThemeMode;
}

const EditorWorkspace: React.FC<EditorWorkspaceProps> = ({
  problem,
  selectedLanguage,
  geminiApiKey,
  onProblemSolved,
  theme,
}) => {
  const timerRef = useRef<ProblemTimerHandle>(null);
  const saveTimeoutRef = useRef<number | null>(null);
  const splitContainerRef = useRef<HTMLDivElement>(null);

  const [editorPct, setEditorPct] = useState<number>(62);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);

  const [drafts, setDrafts] = useState<Record<Language, string>>({
    python: '',
    java: '',
    cpp: '',
    c: '',
  });
  const [saveState, setSaveState] = useState<'saving' | 'saved'>('saved');
  const [customInput, setCustomInput] = useState(problem.examples?.[0]?.input || '');
  const [isRunningCustom, setIsRunningCustom] = useState(false);
  const [isRunningTests, setIsRunningTests] = useState(false);
  const [runResult, setRunResult] = useState<ExecutionResult | null>(null);
  const [testResults, setTestResults] = useState<TestSuiteResult | null>(null);
  const [solvedTimeSeconds, setSolvedTimeSeconds] = useState<number | null>(null);
  const [activeBottomTab, setActiveBottomTab] = useState<'tests' | 'run'>('tests');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [unlockToken, setUnlockToken] = useState<string | undefined>(undefined);
  const [solutionCode, setSolutionCode] = useState('');
  const [solutionExplanation, setSolutionExplanation] = useState('');
  const [solutionModalOpen, setSolutionModalOpen] = useState(false);
  const [cursorPos, setCursorPos] = useState({ line: 1, column: 1 });
  const [actionError, setActionError] = useState('');

  // Draggable horizontal split handler
  useEffect(() => {
    if (!isDraggingSplit) return;
    const handleMove = (e: MouseEvent | TouchEvent) => {
      if (!splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
      const rel = ((clientY - rect.top) / rect.height) * 100;
      setEditorPct(Math.min(76, Math.max(36, Math.round(rel))));
    };
    const handleUp = () => setIsDraggingSplit(false);

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('touchmove', handleMove);
    window.addEventListener('mouseup', handleUp);
    window.addEventListener('touchend', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('touchmove', handleMove);
      window.removeEventListener('mouseup', handleUp);
      window.removeEventListener('touchend', handleUp);
    };
  }, [isDraggingSplit]);

  useEffect(() => {
    let active = true;
    (async () => {
      const nextDrafts: Record<Language, string> = {
        python: getLocalDraft(problem.id, 'python') ?? problem.starterCodeByLanguage?.python ?? '',
        java: getLocalDraft(problem.id, 'java') ?? problem.starterCodeByLanguage?.java ?? '',
        cpp: getLocalDraft(problem.id, 'cpp') ?? problem.starterCodeByLanguage?.cpp ?? '',
        c: getLocalDraft(problem.id, 'c') ?? problem.starterCodeByLanguage?.c ?? '',
      };

      try {
        const saved = await apiClient.getDraft(problem.id, selectedLanguage);
        const local = getLocalDraft(problem.id, selectedLanguage);
        if (local !== null) {
          nextDrafts[selectedLanguage] = local;
        } else if (saved) {
          nextDrafts[selectedLanguage] = saved;
        }
      } catch {
        // fallback to starter/local
      }

      if (!active) return;
      setDrafts(nextDrafts);
      setSaveState('saved');
      setCustomInput(problem.examples?.[0]?.input || '');
      setTestResults(null);
      setSolvedTimeSeconds(null);
      setRunResult(null);
      setIsUnlocked(false);
      setUnlockToken(undefined);
      setActionError('');
    })();
    return () => {
      active = false;
    };
  }, [problem.id]);

  // Changing language never resets timer, notes, or other languages' drafts
  useEffect(() => {
    let active = true;
    (async () => {
      const local = getLocalDraft(problem.id, selectedLanguage);
      if (local !== null) {
        if (active) setDrafts((prev) => ({ ...prev, [selectedLanguage]: local }));
        return;
      }
      try {
        const saved = await apiClient.getDraft(problem.id, selectedLanguage);
        if (active && saved) {
          setDrafts((prev) => ({ ...prev, [selectedLanguage]: saved }));
        }
      } catch {
        // ignore
      }
    })();
    setIsUnlocked(false);
    setUnlockToken(undefined);
    return () => {
      active = false;
    };
  }, [selectedLanguage, problem.id]);

  const currentCode =
    drafts[selectedLanguage] ?? problem.starterCodeByLanguage?.[selectedLanguage] ?? '';

  const persistDraftNow = (codeToSave: string) => {
    saveLocalDraft(problem.id, selectedLanguage, codeToSave);
    setSaveState('saving');
    if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = window.setTimeout(() => {
      apiClient
        .saveDraft(problem.id, selectedLanguage, codeToSave)
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('saved'));
    }, 250);
  };

  const handleCodeChange = (val: string | undefined) => {
    const nextCode = val ?? '';
    setDrafts((prev) => ({ ...prev, [selectedLanguage]: nextCode }));
    timerRef.current?.notifyActivity();
    if (isUnlocked) {
      setIsUnlocked(false);
      setUnlockToken(undefined);
    }
    persistDraftNow(nextCode);
  };

  const handleResetStarter = () => {
    const starter = problem.starterCodeByLanguage?.[selectedLanguage] || '';
    setDrafts((prev) => ({ ...prev, [selectedLanguage]: starter }));
    setIsUnlocked(false);
    setUnlockToken(undefined);
    persistDraftNow(starter);
  };

  const handleClearEditor = () => {
    setDrafts((prev) => ({ ...prev, [selectedLanguage]: '' }));
    setIsUnlocked(false);
    setUnlockToken(undefined);
    persistDraftNow('');
  };

  const handleRunCustom = async () => {
    setActionError('');
    setIsRunningCustom(true);
    setActiveBottomTab('run');
    timerRef.current?.notifyActivity();
    try {
      const res = await apiClient.runCustomCode(selectedLanguage, currentCode, customInput);
      setRunResult(res);
    } catch (err: any) {
      setRunResult({
        stdout: '',
        stderr: err.message || 'Execution failed',
        exitCode: 1,
        executionTimeMs: 0,
        timedOut: false,
        runtimeError: err.message,
      });
    } finally {
      setIsRunningCustom(false);
    }
  };

  const handleRunTests = async () => {
    setActionError('');
    setIsRunningTests(true);
    setActiveBottomTab('tests');
    timerRef.current?.notifyActivity();
    try {
      const res = await apiClient.runTestSuite(problem.id, selectedLanguage, currentCode);
      setTestResults(res);
      if (res.allPassed) {
        setIsUnlocked(true);
        setUnlockToken(res.unlockToken);
        const finalTime = timerRef.current?.stopAndRecordSolve() ?? 0;
        setSolvedTimeSeconds(finalTime);
        apiClient.saveSolveTime(problem.id, finalTime).catch(() => {});
        onProblemSolved(problem, selectedLanguage, finalTime);
        try {
          confetti({
            particleCount: 80,
            spread: 60,
            origin: { y: 0.7 },
            colors: ['#E23B4D', '#34D3A8', '#F5C242', '#FBEAEC'],
          });
        } catch {
          // ignore
        }
      } else {
        setIsUnlocked(false);
        setUnlockToken(undefined);
        setSolvedTimeSeconds(null);
      }
    } catch (err: any) {
      setActionError(err.message || 'Error running tests');
    } finally {
      setIsRunningTests(false);
    }
  };

  const handleViewSolution = async () => {
    setActionError('');
    if (!isUnlocked) {
      setSolutionModalOpen(true);
      return;
    }
    try {
      const data = await apiClient.revealSolution(
        problem.id,
        selectedLanguage,
        currentCode,
        unlockToken
      );
      setSolutionCode(data.solutionCode);
      setSolutionExplanation(data.explanation);
      setSolutionModalOpen(true);
    } catch (err: any) {
      setActionError(err.message || 'Unable to reveal solution');
    }
  };

  const activeErrorLine =
    activeBottomTab === 'run'
      ? runResult?.line
      : testResults?.results.find((r) => !r.passed && r.line)?.line;

  return (
    <div className="cc-card h-full flex flex-col overflow-hidden">
      {/* Top Editor Header: Active Lang Badge (NO duplicate selector), Cursor/Saved, Timer Pill, Reset & Clear */}
      <div
        className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 flex-shrink-0"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <span
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-bold border"
            style={{
              background: 'var(--primary-soft)',
              color: 'var(--primary)',
              borderColor: 'var(--border)',
            }}
            title="Switch language using the LANG selector in the top header"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>{LANG_DISPLAY[selectedLanguage]}</span>
          </span>

          <span
            className="hidden sm:inline text-xs font-code"
            style={{ color: 'var(--text-muted)' }}
          >
            Ln {cursorPos.line}, Col {cursorPos.column}
          </span>

          <span
            className="text-xs font-semibold flex items-center gap-1"
            style={{ color: 'var(--success-text)' }}
            aria-live="polite"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{saveState === 'saving' ? 'Saving…' : 'Saved'}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <ProblemTimer ref={timerRef} problemId={problem.id} />

          <div
            className="h-5 w-px hidden sm:block"
            style={{ background: 'var(--border-strong)' }}
          />

          <button
            type="button"
            onClick={handleResetStarter}
            className="cc-btn cc-btn-secondary cc-btn-sm"
            title="Reset code to original starter template"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={handleClearEditor}
            className="cc-btn cc-btn-secondary cc-btn-sm"
            title="Clear all editor content"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Split Area: Editor + Action Toolbar / Draggable Divider / Results Panel */}
      <div ref={splitContainerRef} className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex flex-col min-h-[190px]" style={{ height: `${editorPct}%` }}>
          <div className="flex-1 min-h-0 relative">
            <CodeEditor
              language={selectedLanguage}
              code={currentCode}
              onChange={handleCodeChange}
              errorLine={activeErrorLine}
              onCursorChange={(line, column) => setCursorPos({ line, column })}
              onUserActivity={() => timerRef.current?.notifyActivity()}
              theme={theme}
            />
          </div>

          {/* Action Toolbar */}
          <div
            className="px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2.5 flex-shrink-0"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={handleRunCustom}
                disabled={isRunningCustom || isRunningTests}
                className="cc-btn cc-btn-success cc-btn-md"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Run code</span>
              </button>

              <button
                type="button"
                onClick={handleRunTests}
                disabled={isRunningTests || isRunningCustom}
                className="cc-btn cc-btn-secondary cc-btn-md"
              >
                <FlaskConical className="w-4 h-4" />
                <span>Sample test</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleViewSolution}
              className={`cc-btn cc-btn-md ${isUnlocked ? 'cc-btn-primary' : 'cc-btn-secondary'}`}
              title={
                isUnlocked
                  ? 'View verified reference solution'
                  : 'Solve or pass all tests to unlock'
              }
            >
              {isUnlocked ? (
                <KeyRound className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              <span>View solution</span>
            </button>
          </div>
        </div>

        {/* Draggable Horizontal Divider */}
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize editor and test results panels"
          tabIndex={0}
          onMouseDown={() => setIsDraggingSplit(true)}
          onTouchStart={() => setIsDraggingSplit(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') setEditorPct((p) => Math.max(36, p - 4));
            if (e.key === 'ArrowDown') setEditorPct((p) => Math.min(76, p + 4));
          }}
          className="h-2.5 border-t border-b cursor-row-resize flex items-center justify-center flex-shrink-0 select-none transition-colors hover:opacity-90"
          style={{
            background: 'var(--editor-bar)',
            borderColor: 'var(--editor-border)',
          }}
          title="Drag to resize editor and results"
        >
          <GripHorizontal className="w-4 h-3" style={{ color: 'var(--editor-muted)' }} />
        </div>

        {actionError && (
          <div
            className="px-4 py-2 border-b text-xs flex items-center gap-2 flex-shrink-0"
            style={{
              background: 'var(--danger-soft)',
              borderColor: 'rgba(242, 120, 58, 0.45)',
              color: 'var(--danger-text)',
            }}
          >
            <AlertTriangle className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--danger)' }} />
            <span>{actionError}</span>
          </div>
        )}

        {/* Bottom Results & STDIN Console */}
        <div
          className="flex-1 min-h-[140px] flex flex-col overflow-hidden"
          style={{ background: 'var(--editor)' }}
        >
          <div
            className="flex items-center border-b px-3 flex-shrink-0"
            style={{
              background: 'var(--editor-bar)',
              borderColor: 'var(--editor-border)',
            }}
          >
            <button
              type="button"
              onClick={() => setActiveBottomTab('tests')}
              className="px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 border-b-2 transition-colors"
              style={
                activeBottomTab === 'tests'
                  ? {
                      borderColor: 'var(--primary)',
                      color: 'var(--editor-text)',
                      background: 'var(--editor)',
                    }
                  : {
                      borderColor: 'transparent',
                      color: 'var(--editor-muted)',
                    }
              }
            >
              <CheckSquare className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
              <span>Test results</span>
              {testResults && (
                <span
                  className="text-[11px] rounded-full px-2 py-0.5 font-bold"
                  style={
                    testResults.allPassed
                      ? { background: 'var(--success)', color: 'var(--on-success)' }
                      : { background: 'var(--danger)', color: 'var(--on-primary)' }
                  }
                >
                  {testResults.passedTests}/{testResults.totalTests}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveBottomTab('run')}
              className="px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 border-b-2 transition-colors"
              style={
                activeBottomTab === 'run'
                  ? {
                      borderColor: 'var(--success)',
                      color: 'var(--editor-text)',
                      background: 'var(--editor)',
                    }
                  : {
                      borderColor: 'transparent',
                      color: 'var(--editor-muted)',
                    }
              }
            >
              <Code2 className="w-3.5 h-3.5" style={{ color: 'var(--success)' }} />
              <span>Custom run / STDIN</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto wine-scroll">
            {activeBottomTab === 'tests' ? (
              <TestResultsPanel
                problemId={problem.id}
                language={selectedLanguage}
                code={currentCode}
                geminiApiKey={geminiApiKey}
                testResults={testResults}
                isRunning={isRunningTests}
                solvedTimeSeconds={solvedTimeSeconds}
              />
            ) : (
              <CustomRunPanel
                problemId={problem.id}
                language={selectedLanguage}
                code={currentCode}
                geminiApiKey={geminiApiKey}
                customInput={customInput}
                setCustomInput={setCustomInput}
                runResult={runResult}
                isRunning={isRunningCustom}
              />
            )}
          </div>
        </div>
      </div>

      <SolutionModal
        isOpen={solutionModalOpen}
        onClose={() => setSolutionModalOpen(false)}
        isUnlocked={isUnlocked}
        solutionCode={solutionCode}
        explanation={solutionExplanation}
        language={selectedLanguage}
        totalTests={testResults?.totalTests || problem.testCases?.length || 8}
        passedTests={testResults?.passedTests || 0}
      />
    </div>
  );
};

interface PracticeViewProps {
  problem: PublicProblem;
  selectedLanguage: Language;
  geminiApiKey?: string;
  onNewProblemClick: () => void;
  onProblemUpdated: (updated: PublicProblem) => void;
  onProblemSolved: (problem: PublicProblem, language: Language, solveTimeSeconds: number) => void;
  isBookmarked: boolean;
  onToggleBookmark: (problemId: string) => void;
  isDailyChallenge?: boolean;
  onNoteChanged?: (problemId: string, hasNote: boolean) => void;
  theme: ThemeMode;
}

export const PracticeView: React.FC<PracticeViewProps> = ({
  problem,
  selectedLanguage,
  geminiApiKey,
  onNewProblemClick,
  onProblemUpdated,
  onProblemSolved,
  isBookmarked,
  onToggleBookmark,
  isDailyChallenge = false,
  onNoteChanged,
  theme,
}) => {
  const [editOpen, setEditOpen] = useState(false);

  return (
    <div className="max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-4 flex-1 flex flex-col lg:h-[calc(100vh-76px)] lg:min-h-[600px]">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 h-full min-h-0 lg:overflow-hidden">
        <div className="lg:col-span-5 lg:h-full lg:overflow-hidden flex flex-col">
          <ProblemPanel
            problem={problem}
            onEditClick={() => setEditOpen(true)}
            onNewProblemClick={onNewProblemClick}
            isBookmarked={isBookmarked}
            onToggleBookmark={onToggleBookmark}
            isDailyChallenge={isDailyChallenge}
            onNoteChanged={onNoteChanged}
          />
        </div>
        <div className="lg:col-span-7 lg:h-full lg:overflow-hidden flex flex-col min-h-[580px] lg:min-h-0">
          <EditorWorkspace
            problem={problem}
            selectedLanguage={selectedLanguage}
            geminiApiKey={geminiApiKey}
            onProblemSolved={onProblemSolved}
            theme={theme}
          />
        </div>
      </div>

      <EditProblemModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        problem={problem}
        onSave={onProblemUpdated}
      />
    </div>
  );
};
