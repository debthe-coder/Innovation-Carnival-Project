import React, { useEffect, useState } from 'react';
import { Code2, Clock, AlertTriangle, Sparkles, RefreshCw } from 'lucide-react';
import { apiClient } from '../api/client';
import { ExecutionResult, ExplainErrorResponse, Language } from '../types';

interface CustomRunPanelProps {
  problemId: string;
  language: Language;
  code: string;
  geminiApiKey?: string;
  customInput: string;
  setCustomInput: (val: string) => void;
  runResult: ExecutionResult | null;
  isRunning: boolean;
}

export const CustomRunPanel: React.FC<CustomRunPanelProps> = ({
  problemId,
  language,
  code,
  geminiApiKey,
  customInput,
  setCustomInput,
  runResult,
  isRunning,
}) => {
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState('');
  const [aiExplain, setAiExplain] = useState<ExplainErrorResponse | null>(null);

  useEffect(() => {
    setAiExplain(null);
    setExplainError('');
  }, [runResult, problemId]);

  const hasFailure = Boolean(
    runResult &&
      (runResult.compilationError ||
        runResult.runtimeError ||
        runResult.timedOut ||
        runResult.exitCode !== 0)
  );

  const handleExplainError = async () => {
    if (!runResult) return;
    setExplainLoading(true);
    setExplainError('');
    try {
      const failureCategory = runResult.compilationError
        ? 'Compilation Error'
        : runResult.timedOut
          ? 'Time Limit Exceeded'
          : 'Runtime Error';
      const res = await apiClient.explainError({
        problemId,
        language,
        code,
        failureCategory,
        errorMessage: runResult.compilationError || runResult.runtimeError || runResult.stderr,
        line: runResult.line,
        input: customInput,
        actualOutput: runResult.stdout,
        geminiApiKey,
      });
      setAiExplain(res);
    } catch (err: any) {
      setExplainError(err.message || 'Could not explain error.');
    } finally {
      setExplainLoading(false);
    }
  };

  return (
    <div
      className="text-xs p-4 space-y-4"
      style={{ background: 'var(--editor)', color: 'var(--editor-text)' }}
    >
      <div className="space-y-1.5">
        <div className="flex items-center justify-between" style={{ color: 'var(--editor-muted)' }}>
          <label className="text-xs font-bold flex items-center gap-1.5">
            <Code2 className="w-3.5 h-3.5" style={{ color: 'var(--success)' }} />
            <span>Custom standard input (STDIN)</span>
          </label>
          <span className="text-[11px]">Piped directly to program</span>
        </div>
        <textarea
          rows={3}
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          placeholder="Enter custom input here..."
          className="w-full p-3 rounded-2xl border font-code text-xs leading-relaxed resize-y focus:outline-none"
          style={{
            background: 'var(--editor-bar)',
            borderColor: 'var(--editor-border)',
            color: 'var(--editor-text)',
          }}
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between" style={{ color: 'var(--editor-muted)' }}>
          <span className="text-xs font-bold">Execution output (STDOUT)</span>
          {runResult && (
            <div className="flex items-center gap-3 text-[11px]">
              {hasFailure && (
                <button
                  type="button"
                  onClick={handleExplainError}
                  disabled={explainLoading}
                  className="cc-btn cc-btn-secondary cc-btn-sm"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{explainLoading ? 'Analyzing…' : 'Explain my error'}</span>
                </button>
              )}
              <span className="flex items-center gap-1 tabular-nums">
                <Clock className="w-3 h-3" />
                {runResult.executionTimeMs}ms
              </span>
              <span
                className="font-bold"
                style={{ color: runResult.exitCode === 0 ? 'var(--success)' : 'var(--danger)' }}
              >
                Exit {runResult.exitCode}
              </span>
            </div>
          )}
        </div>

        {explainError && (
          <div
            className="p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs"
            style={{
              background: 'rgba(242, 120, 58, 0.14)',
              borderColor: 'rgba(242, 120, 58, 0.5)',
              color: '#FFB58E',
            }}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" style={{ color: 'var(--danger)' }} />
              <span>{explainError}</span>
            </div>
            <button
              type="button"
              onClick={handleExplainError}
              className="cc-btn cc-btn-secondary cc-btn-sm"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {aiExplain && (
          <div
            className="cc-modal-enter p-3.5 rounded-2xl border space-y-2 text-xs"
            style={{
              background: 'var(--editor-bar)',
              borderColor: 'rgba(245, 194, 66, 0.45)',
            }}
          >
            <div className="font-bold flex items-center gap-1.5" style={{ color: '#F5C242' }}>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tutor Explanation</span>
            </div>
            <p className="leading-relaxed">{aiExplain.explanation}</p>
            <div
              className="p-2.5 rounded-xl border text-[11px]"
              style={{
                background: 'rgba(52, 211, 168, 0.10)',
                borderColor: 'rgba(52, 211, 168, 0.35)',
                color: '#7CF2D2',
              }}
            >
              <strong>Nudge:</strong> {aiExplain.nudge}
            </div>
          </div>
        )}

        {isRunning ? (
          <div
            className="p-6 rounded-2xl border text-center space-y-2"
            style={{
              background: 'var(--editor-bar)',
              borderColor: 'var(--editor-border)',
              color: 'var(--editor-muted)',
            }}
          >
            <div
              className="inline-block w-5 h-5 border-2 border-t-transparent animate-spin rounded-full"
              style={{ borderColor: 'var(--success)', borderTopColor: 'transparent' }}
            />
            <div className="text-xs font-bold" style={{ color: 'var(--success)' }}>
              Executing program in sandbox...
            </div>
          </div>
        ) : runResult ? (
          <div className="space-y-2">
            {runResult.compilationError && (
              <div
                className="p-3 rounded-2xl border space-y-1"
                style={{
                  background: 'rgba(242, 120, 58, 0.14)',
                  borderColor: 'rgba(242, 120, 58, 0.5)',
                  color: '#FFB58E',
                }}
              >
                <div className="font-bold flex items-center gap-1.5" style={{ color: 'var(--danger)' }}>
                  <AlertTriangle className="w-4 h-4" />
                  <span>Compilation error</span>
                  {runResult.line && <span>(Line {runResult.line})</span>}
                </div>
                <pre className="text-[11px] font-code whitespace-pre-wrap overflow-x-auto">
                  {runResult.compilationError}
                </pre>
              </div>
            )}

            {runResult.runtimeError && (
              <div
                className="p-3 rounded-2xl border space-y-1"
                style={{
                  background: 'rgba(242, 120, 58, 0.14)',
                  borderColor: 'rgba(242, 120, 58, 0.5)',
                  color: '#FFB58E',
                }}
              >
                <div className="font-bold flex items-center gap-1.5" style={{ color: 'var(--danger)' }}>
                  <AlertTriangle className="w-4 h-4" />
                  <span>Runtime error</span>
                  {runResult.line && <span>(Line {runResult.line})</span>}
                </div>
                <pre className="text-[11px] font-code whitespace-pre-wrap overflow-x-auto">
                  {runResult.runtimeError}
                </pre>
              </div>
            )}

            {runResult.timedOut && (
              <div
                className="p-3 rounded-2xl border font-bold flex items-center gap-1.5"
                style={{
                  background: 'rgba(245, 194, 66, 0.15)',
                  borderColor: 'rgba(245, 194, 66, 0.45)',
                  color: '#FAD876',
                }}
              >
                <Clock className="w-4 h-4" />
                <span>Time limit exceeded</span>
              </div>
            )}

            <pre
              className="p-3.5 rounded-2xl border font-code overflow-x-auto whitespace-pre-wrap min-h-[70px]"
              style={{
                background: 'var(--editor-bar)',
                borderColor: 'var(--editor-border)',
                color: 'var(--editor-text)',
              }}
            >
              {runResult.stdout || (runResult.exitCode === 0 ? '(No output generated)' : '')}
            </pre>
          </div>
        ) : (
          <div
            className="p-6 rounded-2xl border text-center text-xs"
            style={{
              background: 'var(--editor-bar)',
              borderColor: 'var(--editor-border)',
              color: 'var(--editor-muted)',
            }}
          >
            Click <strong style={{ color: 'var(--success)' }}>Run code</strong> above to execute against your custom input.
          </div>
        )}
      </div>
    </div>
  );
};
