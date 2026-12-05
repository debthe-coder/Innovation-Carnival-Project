import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Clock,
  Lock,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { apiClient } from '../api/client';
import {
  ExplainErrorResponse,
  Language,
  TestCaseEvaluation,
  TestSuiteResult,
} from '../types';
import { formatDuration } from '../utils/timerStorage';

interface TestResultsPanelProps {
  problemId: string;
  language: Language;
  code: string;
  geminiApiKey?: string;
  testResults: TestSuiteResult | null;
  isRunning: boolean;
  solvedTimeSeconds?: number | null;
}

function renderDiffSegments(
  expected: string,
  actual: string,
  side: 'expected' | 'actual'
): React.ReactNode {
  const expLines = (expected || '').split('\n');
  const actLines = (actual || '').split('\n');
  const maxLines = Math.max(expLines.length, actLines.length);

  const lines = side === 'expected' ? expLines : actLines;

  return (
    <div className="space-y-0.5 font-code">
      {Array.from({ length: maxLines }).map((_, lineIdx) => {
        const expLine = expLines[lineIdx];
        const actLine = actLines[lineIdx];
        const curLine = lines[lineIdx];

        if (curLine === undefined) {
          return (
            <div
              key={lineIdx}
              className="px-1 rounded bg-white/5 italic select-none"
              style={{ color: 'var(--editor-muted)' }}
            >
              (missing line {lineIdx + 1})
            </div>
          );
        }

        if (expLine === actLine) {
          return (
            <div key={lineIdx} className="px-1 whitespace-pre-wrap break-all">
              {curLine === '' ? ' ' : curLine}
            </div>
          );
        }

        const otherLine = side === 'expected' ? actLine || '' : expLine || '';
        let prefixLen = 0;
        const minLen = Math.min(curLine.length, otherLine.length);
        while (prefixLen < minLen && curLine[prefixLen] === otherLine[prefixLen]) {
          prefixLen++;
        }

        let suffixLen = 0;
        while (
          suffixLen < minLen - prefixLen &&
          curLine[curLine.length - 1 - suffixLen] === otherLine[otherLine.length - 1 - suffixLen]
        ) {
          suffixLen++;
        }

        const prefix = curLine.slice(0, prefixLen);
        const diffPart = curLine.slice(prefixLen, curLine.length - suffixLen);
        const suffix = suffixLen > 0 ? curLine.slice(curLine.length - suffixLen) : '';

        return (
          <div
            key={lineIdx}
            className="px-1 rounded whitespace-pre-wrap break-all"
            style={{
              background:
                side === 'expected' ? 'rgba(52, 211, 168, 0.12)' : 'rgba(242, 120, 58, 0.12)',
            }}
          >
            <span>{prefix}</span>
            <mark
              className="font-bold rounded-sm px-0.5 border-b"
              style={
                side === 'expected'
                  ? {
                      background: 'rgba(52, 211, 168, 0.25)',
                      color: '#6CF0C9',
                      borderColor: '#34D3A8',
                    }
                  : {
                      background: 'rgba(242, 120, 58, 0.28)',
                      color: '#FFB58E',
                      borderColor: '#F2783A',
                    }
              }
            >
              {diffPart || '↵'}
            </mark>
            <span>{suffix}</span>
          </div>
        );
      })}
    </div>
  );
}

export const TestResultsPanel: React.FC<TestResultsPanelProps> = ({
  problemId,
  language,
  code,
  geminiApiKey,
  testResults,
  isRunning,
  solvedTimeSeconds,
}) => {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState('');
  const [aiExplain, setAiExplain] = useState<ExplainErrorResponse | null>(null);

  useEffect(() => {
    setAiExplain(null);
    setExplainError('');
    setExpandedIdx(null);
  }, [testResults, problemId]);

  const firstFailedTest: TestCaseEvaluation | undefined = testResults?.results.find(
    (r) => !r.passed
  );

  const handleExplainError = async (targetTest?: TestCaseEvaluation) => {
    const failing = targetTest || firstFailedTest;
    if (!failing) return;
    setExplainLoading(true);
    setExplainError('');
    try {
      const res = await apiClient.explainError({
        problemId,
        language,
        code,
        failureCategory: failing.failureCategory,
        errorMessage: failing.diagnostic,
        line: failing.line,
        isHidden: failing.isHidden,
        input: failing.input,
        expectedOutput: failing.expectedOutput,
        actualOutput: failing.actualOutput,
        geminiApiKey,
      });
      setAiExplain(res);
    } catch (err: any) {
      setExplainError(err.message || 'Could not generate error explanation.');
    } finally {
      setExplainLoading(false);
    }
  };

  if (isRunning) {
    return (
      <div
        className="p-8 text-center space-y-3"
        style={{ background: 'var(--editor)', color: 'var(--editor-text)' }}
      >
        <div
          className="inline-block w-6 h-6 border-2 border-t-transparent animate-spin rounded-full"
          style={{ borderColor: 'var(--success)', borderTopColor: 'transparent' }}
        />
        <div className="text-xs font-bold tracking-wide" style={{ color: 'var(--success)' }}>
          Running test suite on sandbox runtimes...
        </div>
        <div className="text-xs" style={{ color: 'var(--editor-muted)' }}>
          Compiling source, testing boundary cases, and computing outputs
        </div>
      </div>
    );
  }

  if (!testResults) {
    return (
      <div
        className="p-7 text-center space-y-1.5"
        style={{ background: 'var(--editor)', color: 'var(--editor-muted)' }}
      >
        <div className="text-sm font-bold" style={{ color: 'var(--editor-text)' }}>
          No test results yet
        </div>
        <p className="text-xs max-w-md mx-auto">
          Click <strong style={{ color: 'var(--primary)' }}>Sample test</strong> above to validate your code against public sample and hidden edge cases.
        </p>
      </div>
    );
  }

  const { totalTests, passedTests, allPassed, results, summary } = testResults;
  const pct = totalTests > 0 ? Math.round((passedTests / totalTests) * 100) : 0;

  return (
    <div
      className="text-xs p-4 space-y-3.5"
      style={{ background: 'var(--editor)', color: 'var(--editor-text)' }}
    >
      {/* Progress Summary Card */}
      <div
        className="p-3.5 rounded-2xl border space-y-2.5"
        style={{
          background: 'var(--editor-bar)',
          borderColor: 'var(--editor-border)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {allPassed ? (
              <span
                className="font-bold text-sm flex items-center gap-1.5"
                style={{ color: 'var(--success)' }}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>All tests passed</span>
              </span>
            ) : (
              <span className="font-bold text-sm flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" style={{ color: 'var(--danger)' }} />
                <span>{summary || `${passedTests}/${totalTests} tests passed`}</span>
              </span>
            )}

            {allPassed && typeof solvedTimeSeconds === 'number' && (
              <span
                className="px-2.5 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 border"
                style={{
                  background: 'rgba(52, 211, 168, 0.16)',
                  borderColor: 'rgba(52, 211, 168, 0.45)',
                  color: '#7CF2D2',
                }}
              >
                <Clock className="w-3 h-3" />
                <span>Solved in {formatDuration(solvedTimeSeconds)}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {!allPassed && firstFailedTest && (
              <button
                type="button"
                onClick={() => handleExplainError(firstFailedTest)}
                disabled={explainLoading}
                className="cc-btn cc-btn-secondary cc-btn-sm"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{explainLoading ? 'Analyzing error…' : 'Explain my error'}</span>
              </button>
            )}
            <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--editor-muted)' }}>
              {pct}% pass rate
            </span>
          </div>
        </div>

        <div
          className="w-full h-2.5 rounded-full overflow-hidden"
          style={{ background: 'rgba(255, 255, 255, 0.08)' }}
        >
          <div
            className="h-full transition-all duration-300 rounded-full"
            style={{
              width: `${pct}%`,
              background: allPassed
                ? 'var(--success)'
                : passedTests > 0
                  ? 'var(--warning)'
                  : 'var(--danger)',
            }}
          />
        </div>
      </div>

      {/* Explain My Error Card */}
      {explainLoading && (
        <div
          className="p-3 rounded-2xl border flex items-center gap-2 text-xs"
          style={{
            background: 'rgba(245, 194, 66, 0.12)',
            borderColor: 'rgba(245, 194, 66, 0.45)',
            color: '#FAD876',
          }}
        >
          <div
            className="w-3.5 h-3.5 border-2 border-t-transparent rounded-full animate-spin"
            style={{ borderColor: '#F5C242', borderTopColor: 'transparent' }}
          />
          <span>Analyzing your failing test and generating a helpful nudge...</span>
        </div>
      )}

      {explainError && (
        <div
          className="p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs"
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
            onClick={() => handleExplainError(firstFailedTest)}
            className="cc-btn cc-btn-secondary cc-btn-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {aiExplain && (
        <div
          className="cc-modal-enter p-4 rounded-2xl border space-y-2 text-xs"
          style={{
            background: 'var(--editor-bar)',
            borderColor: 'rgba(245, 194, 66, 0.45)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="font-bold flex items-center gap-1.5" style={{ color: '#F5C242' }}>
              <Sparkles className="w-4 h-4" />
              <span>Tutor Explanation (No spoilers)</span>
            </span>
            <span className="text-[11px]" style={{ color: 'var(--editor-muted)' }}>
              {aiExplain.source === 'ai' ? 'AI Coach' : 'Smart Diagnostic'}
            </span>
          </div>
          <p className="leading-relaxed" style={{ color: 'var(--editor-text)' }}>
            {aiExplain.explanation}
          </p>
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

      {/* Expandable Test Rows */}
      <div className="space-y-2">
        {results.map((tc, idx) => {
          const isOpen = expandedIdx === idx;
          return (
            <div
              key={tc.testId || idx}
              className="rounded-2xl border transition-colors overflow-hidden"
              style={
                tc.passed
                  ? {
                      borderColor: 'rgba(52, 211, 168, 0.35)',
                      background: 'rgba(52, 211, 168, 0.08)',
                    }
                  : {
                      borderColor: 'rgba(242, 120, 58, 0.50)',
                      background: 'rgba(242, 120, 58, 0.10)',
                    }
              }
            >
              <button
                type="button"
                onClick={() => setExpandedIdx(isOpen ? null : idx)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-white/5 transition-colors"
              >
                <div className="flex items-center gap-2">
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4" style={{ color: 'var(--editor-muted)' }} />
                  ) : (
                    <ChevronRight className="w-4 h-4" style={{ color: 'var(--editor-muted)' }} />
                  )}
                  <span className="font-bold">
                    Test {tc.testNumber || idx + 1}
                  </span>
                  {tc.isHidden && (
                    <span
                      className="text-[10px] rounded-full px-2 py-0.5 border font-semibold"
                      style={{
                        borderColor: 'var(--editor-border)',
                        color: 'var(--editor-muted)',
                      }}
                    >
                      Hidden
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className="text-[11px] flex items-center gap-1 tabular-nums"
                    style={{ color: 'var(--editor-muted)' }}
                  >
                    <Clock className="w-3 h-3" />
                    {tc.executionTimeMs}ms
                  </span>
                  {tc.passed ? (
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                      style={{
                        background: 'rgba(52, 211, 168, 0.22)',
                        color: '#7CF2D2',
                      }}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Pass</span>
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                      style={{
                        background: 'rgba(242, 120, 58, 0.24)',
                        color: '#FFB58E',
                      }}
                    >
                      <AlertTriangle className="w-3 h-3" style={{ color: 'var(--danger)' }} />
                      <span>Fail</span>
                    </span>
                  )}
                </div>
              </button>

              {isOpen && (
                <div
                  className="p-3.5 border-t space-y-3 text-xs"
                  style={{
                    borderColor: 'var(--editor-border)',
                    background: 'var(--editor-bar)',
                  }}
                >
                  {tc.failureCategory && (
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span
                          className="px-2.5 py-1 rounded-full border text-[11px] font-bold inline-flex items-center gap-1"
                          style={{
                            background: 'rgba(242, 120, 58, 0.22)',
                            borderColor: 'rgba(242, 120, 58, 0.55)',
                            color: '#FFB58E',
                          }}
                        >
                          <AlertTriangle className="w-3 h-3" style={{ color: 'var(--danger)' }} />
                          <span>{tc.failureCategory}</span>
                        </span>
                        {tc.line && (
                          <span className="text-[11px]" style={{ color: '#F5C242' }}>
                            Line {tc.line}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleExplainError(tc)}
                        disabled={explainLoading}
                        className="cc-btn cc-btn-secondary cc-btn-sm"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Explain this failure</span>
                      </button>
                    </div>
                  )}

                  {tc.isHidden ? (
                    <div
                      className="p-3 rounded-xl border space-y-1.5"
                      style={{
                        background: 'var(--editor)',
                        borderColor: 'var(--editor-border)',
                      }}
                    >
                      <div className="flex items-center gap-1.5 font-bold" style={{ color: '#F5C242' }}>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Hidden validation test case</span>
                      </div>
                      <p className="text-[11px] leading-relaxed" style={{ color: 'var(--editor-muted)' }}>
                        Input and expected output stay server-side to guarantee authentic solution verification.
                      </p>
                      {tc.diagnostic && (
                        <div className="pt-1 text-[11px] font-code whitespace-pre-wrap" style={{ color: '#FFB58E' }}>
                          {tc.diagnostic}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div>
                        <div className="text-[11px] font-bold mb-1" style={{ color: 'var(--editor-muted)' }}>
                          Input
                        </div>
                        <pre
                          className="p-2.5 rounded-xl border overflow-x-auto whitespace-pre-wrap font-code"
                          style={{
                            background: 'var(--editor)',
                            borderColor: 'var(--editor-border)',
                            color: 'var(--editor-text)',
                          }}
                        >
                          {tc.input || '(empty)'}
                        </pre>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        <div>
                          <div className="text-[11px] font-bold mb-1" style={{ color: 'var(--editor-muted)' }}>
                            Expected output
                          </div>
                          <div
                            className="p-2.5 rounded-xl border overflow-x-auto font-code"
                            style={{
                              background: 'var(--editor)',
                              borderColor: 'rgba(52, 211, 168, 0.35)',
                              color: '#7CF2D2',
                            }}
                          >
                            {tc.passed ? (
                              <pre className="whitespace-pre-wrap font-bold">
                                {tc.expectedOutput || '(empty)'}
                              </pre>
                            ) : (
                              renderDiffSegments(
                                tc.expectedOutput || '',
                                tc.actualOutput || '',
                                'expected'
                              )
                            )}
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] font-bold mb-1" style={{ color: 'var(--editor-muted)' }}>
                            Your output
                          </div>
                          <div
                            className="p-2.5 rounded-xl border overflow-x-auto font-code"
                            style={{
                              background: 'var(--editor)',
                              borderColor: tc.passed
                                ? 'rgba(52, 211, 168, 0.35)'
                                : 'rgba(242, 120, 58, 0.50)',
                              color: tc.passed ? '#7CF2D2' : '#FFB58E',
                            }}
                          >
                            {tc.passed ? (
                              <pre className="whitespace-pre-wrap">
                                {tc.actualOutput || '(no output)'}
                              </pre>
                            ) : tc.actualOutput ? (
                              renderDiffSegments(
                                tc.expectedOutput || '',
                                tc.actualOutput || '',
                                'actual'
                              )
                            ) : (
                              <span className="italic" style={{ color: 'var(--editor-muted)' }}>
                                (no output)
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {tc.diagnostic && !tc.isHidden && (
                    <div
                      className="p-2.5 rounded-xl border text-[11px] flex items-start gap-2"
                      style={{
                        background: 'rgba(242, 120, 58, 0.14)',
                        borderColor: 'rgba(242, 120, 58, 0.45)',
                        color: '#FFB58E',
                      }}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: 'var(--danger)' }} />
                      <div>
                        <strong>Diagnosis:</strong>{' '}
                        <span className="whitespace-pre-wrap">{tc.diagnostic}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
