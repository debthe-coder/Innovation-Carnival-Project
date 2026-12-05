import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Clock, Pause, Play, RotateCcw, EyeOff, Eye } from 'lucide-react';
import {
  formatDuration,
  getProblemTimer,
  getTimerVisible,
  saveProblemTimer,
  setTimerVisible,
} from '../utils/timerStorage';
import { ConfirmModal } from './ConfirmModal';

export interface ProblemTimerHandle {
  stopAndRecordSolve: () => number;
  notifyActivity: () => void;
}

interface ProblemTimerProps {
  problemId: string;
}

const IDLE_TIMEOUT_MS = 2 * 60 * 1000;

export const ProblemTimer = forwardRef<ProblemTimerHandle, ProblemTimerProps>(
  ({ problemId }, ref) => {
    const initial = getProblemTimer(problemId);
    const [elapsed, setElapsed] = useState<number>(initial.elapsedSeconds);
    const [manualPause, setManualPause] = useState<boolean>(Boolean(initial.pausedByUser));
    const [autoPaused, setAutoPaused] = useState<boolean>(false);
    const [completed, setCompleted] = useState<boolean>(Boolean(initial.completed));
    const [visible, setVisible] = useState<boolean>(() => getTimerVisible());
    const [confirmResetOpen, setConfirmResetOpen] = useState(false);

    const elapsedRef = useRef<number>(initial.elapsedSeconds);
    const bestRef = useRef<number | undefined>(initial.bestSolveSeconds);
    const manualPauseRef = useRef<boolean>(Boolean(initial.pausedByUser));
    const autoPausedRef = useRef<boolean>(false);
    const completedRef = useRef<boolean>(Boolean(initial.completed));
    const lastActivityRef = useRef<number>(Date.now());

    // Sync state when switching problems
    useEffect(() => {
      const rec = getProblemTimer(problemId);
      elapsedRef.current = rec.elapsedSeconds;
      bestRef.current = rec.bestSolveSeconds;
      manualPauseRef.current = Boolean(rec.pausedByUser);
      autoPausedRef.current = document.visibilityState === 'hidden';
      completedRef.current = Boolean(rec.completed);
      lastActivityRef.current = Date.now();

      setElapsed(rec.elapsedSeconds);
      setManualPause(Boolean(rec.pausedByUser));
      setAutoPaused(document.visibilityState === 'hidden');
      setCompleted(Boolean(rec.completed));
    }, [problemId]);

    const persistState = (
      nextElapsed = elapsedRef.current,
      nextManual = manualPauseRef.current,
      nextCompleted = completedRef.current,
      nextBest = bestRef.current
    ) => {
      saveProblemTimer(problemId, {
        elapsedSeconds: nextElapsed,
        bestSolveSeconds: nextBest,
        pausedByUser: nextManual,
        completed: nextCompleted,
        updatedAt: new Date().toISOString(),
      });
    };

    const resumeFromActivity = () => {
      lastActivityRef.current = Date.now();
      if (
        autoPausedRef.current &&
        !manualPauseRef.current &&
        !completedRef.current &&
        document.visibilityState === 'visible'
      ) {
        autoPausedRef.current = false;
        setAutoPaused(false);
      }
    };

    useImperativeHandle(ref, () => ({
      stopAndRecordSolve: () => {
        const solvedTime = elapsedRef.current;
        completedRef.current = true;
        autoPausedRef.current = false;
        setCompleted(true);
        setAutoPaused(false);
        const prevBest = bestRef.current;
        const nextBest =
          typeof prevBest === 'number' && prevBest > 0
            ? Math.min(prevBest, solvedTime)
            : solvedTime;
        bestRef.current = nextBest;
        persistState(solvedTime, manualPauseRef.current, true, nextBest);
        return solvedTime;
      },
      notifyActivity: resumeFromActivity,
    }));

    // Capture-phase activity & visibility listeners
    useEffect(() => {
      const markActive = () => {
        resumeFromActivity();
      };

      const onVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          autoPausedRef.current = true;
          setAutoPaused(true);
          persistState();
        } else {
          lastActivityRef.current = Date.now();
          autoPausedRef.current = false;
          setAutoPaused(false);
        }
      };

      document.addEventListener('visibilitychange', onVisibilityChange);
      document.addEventListener('keydown', markActive, { capture: true, passive: true });
      document.addEventListener('input', markActive, { capture: true, passive: true });
      document.addEventListener('mousedown', markActive, { capture: true, passive: true });
      document.addEventListener('pointerdown', markActive, { capture: true, passive: true });
      document.addEventListener('mousemove', markActive, { capture: true, passive: true });
      document.addEventListener('scroll', markActive, { capture: true, passive: true });
      window.addEventListener('focus', markActive);

      return () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        document.removeEventListener('keydown', markActive, { capture: true });
        document.removeEventListener('input', markActive, { capture: true });
        document.removeEventListener('mousedown', markActive, { capture: true });
        document.removeEventListener('pointerdown', markActive, { capture: true });
        document.removeEventListener('mousemove', markActive, { capture: true });
        document.removeEventListener('scroll', markActive, { capture: true });
        window.removeEventListener('focus', markActive);
        persistState();
      };
    }, [problemId]);

    // Isolated 1-second interval updating ONLY this component
    useEffect(() => {
      const interval = window.setInterval(() => {
        if (completedRef.current || manualPauseRef.current) return;

        if (document.visibilityState === 'hidden') {
          if (!autoPausedRef.current) {
            autoPausedRef.current = true;
            setAutoPaused(true);
          }
          return;
        }

        if (Date.now() - lastActivityRef.current >= IDLE_TIMEOUT_MS) {
          if (!autoPausedRef.current) {
            autoPausedRef.current = true;
            setAutoPaused(true);
            persistState();
          }
          return;
        }

        if (autoPausedRef.current) {
          autoPausedRef.current = false;
          setAutoPaused(false);
        }

        elapsedRef.current += 1;
        setElapsed(elapsedRef.current);

        if (elapsedRef.current % 5 === 0) {
          persistState();
        }
      }, 1000);

      return () => window.clearInterval(interval);
    }, [problemId]);

    const handleTogglePause = () => {
      if (completedRef.current) {
        completedRef.current = false;
        setCompleted(false);
        manualPauseRef.current = false;
        setManualPause(false);
      } else {
        manualPauseRef.current = !manualPauseRef.current;
        setManualPause(manualPauseRef.current);
      }
      lastActivityRef.current = Date.now();
      autoPausedRef.current = false;
      setAutoPaused(false);
      persistState();
    };

    const handleConfirmReset = () => {
      elapsedRef.current = 0;
      completedRef.current = false;
      manualPauseRef.current = false;
      autoPausedRef.current = false;
      lastActivityRef.current = Date.now();
      setElapsed(0);
      setCompleted(false);
      setManualPause(false);
      setAutoPaused(false);
      persistState(0, false, false, bestRef.current);
      setConfirmResetOpen(false);
    };

    const handleToggleVisibility = () => {
      const next = !visible;
      setVisible(next);
      setTimerVisible(next);
    };

    const isPaused = !completed && (manualPause || autoPaused);

    if (!visible) {
      return (
        <button
          type="button"
          onClick={handleToggleVisibility}
          title="Show problem timer"
          aria-label="Show problem timer"
          className="cc-btn cc-btn-secondary cc-btn-sm"
        >
          <Eye className="w-4 h-4" />
          <span>Show timer</span>
        </button>
      );
    }

    return (
      <>
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Timer Pill */}
          <div
            className="h-9 inline-flex items-center gap-2 px-3.5 rounded-full border text-xs font-medium"
            style={{
              background: 'var(--surface-solid)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
              boxShadow: 'var(--shadow-sm)',
            }}
            aria-label="Problem stopwatch"
          >
            <Clock
              className="w-3.5 h-3.5 flex-shrink-0"
              style={{
                color: completed
                  ? 'var(--success)'
                  : isPaused
                    ? 'var(--warning)'
                    : 'var(--primary)',
              }}
            />
            <span className="font-code font-bold tabular-nums" data-testid="problem-timer-value">
              {formatDuration(elapsed)}
            </span>

            {isPaused && (
              <span
                className="text-[10px] px-2 py-0.5 rounded-full font-bold"
                style={{
                  background: 'var(--warning-soft)',
                  color: 'var(--warning-text)',
                }}
              >
                Paused
              </span>
            )}

            {completed && (
              <span
                className="text-[10px] px-2 py-0.5 rounded-full font-bold"
                style={{
                  background: 'var(--success-soft)',
                  color: 'var(--success-text)',
                }}
              >
                Done
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleTogglePause}
            title={isPaused || completed ? 'Resume timer' : 'Pause timer'}
            aria-label={isPaused || completed ? 'Resume timer' : 'Pause timer'}
            className="cc-btn cc-btn-ghost cc-btn-icon-sm"
          >
            {isPaused || completed ? (
              <Play className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
            ) : (
              <Pause className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            title="Reset timer"
            aria-label="Reset timer"
            className="cc-btn cc-btn-ghost cc-btn-icon-sm"
          >
            <RotateCcw className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
          </button>

          <button
            type="button"
            onClick={handleToggleVisibility}
            title="Hide timer"
            aria-label="Hide timer"
            className="cc-btn cc-btn-ghost cc-btn-icon-sm"
          >
            <EyeOff className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
          </button>
        </div>

        <ConfirmModal
          isOpen={confirmResetOpen}
          title="Reset problem timer?"
          description="Reset the elapsed stopwatch for this problem back to 00:00?"
          confirmLabel="Reset timer"
          onConfirm={handleConfirmReset}
          onCancel={() => setConfirmResetOpen(false)}
        />
      </>
    );
  }
);

ProblemTimer.displayName = 'ProblemTimer';
