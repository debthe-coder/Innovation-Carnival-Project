import React, { useState } from 'react';
import {
  Sparkles,
  Trash2,
  ArrowRight,
  AlertTriangle,
  Zap,
  CheckCircle2,
  Cpu,
  ShieldCheck,
  RefreshCw,
  FolderOpen,
  X,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { PublicProblem } from '../types';

interface AddProblemViewProps {
  onProblemCreated: (problem: PublicProblem) => void;
  onOpenExistingProblem: (problem: PublicProblem) => void;
  existingCustomProblems: PublicProblem[];
  geminiApiKey: string;
}

export const AddProblemView: React.FC<AddProblemViewProps> = ({
  onProblemCreated,
  onOpenExistingProblem,
  existingCustomProblems,
  geminiApiKey,
}) => {
  const [customTitle, setCustomTitle] = useState('');
  const [rawText, setRawText] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [loadingStage, setLoadingStage] = useState('');
  const [duplicateMatch, setDuplicateMatch] = useState<PublicProblem | null>(null);

  const quickExamples = [
    {
      label: 'Title only: "prime number"',
      title: 'prime number',
      text: '',
    },
    {
      label: 'Two Sum (Full)',
      title: 'Two Sum',
      text: `Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.
You may assume that each input would have exactly one solution, and you may not use the same element twice.
Input: Array size n on line 1, array elements on line 2, target on line 3.
Output: Two space-separated indices.`,
    },
    {
      label: 'Palindrome String',
      title: 'Palindrome String',
      text: `Given a word s, check whether it is a palindrome (reads identically forwards and backwards).
Print YES if palindrome, otherwise NO.
Constraints: 1 <= length(s) <= 1000.`,
    },
    {
      label: 'Reverse a Linked List',
      title: 'reverse a linked list',
      text: '',
    },
  ];

  const inferTitleCandidate = (): string => {
    if (customTitle.trim()) return customTitle.trim();
    const firstLine =
      rawText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)[0] || '';
    return firstLine
      .replace(/^(problem\s*\d*[:.-]?\s*|question\s*\d*[:.-]?\s*)/i, '')
      .trim()
      .slice(0, 45);
  };

  const runGenerate = async () => {
    setError('');
    setIsAnalyzing(true);
    setLoadingStage('Understanding your problem…');

    const t1 = window.setTimeout(
      () => setLoadingStage('Synthesizing input/output formats and constraints…'),
      650
    );
    const t2 = window.setTimeout(
      () => setLoadingStage('Generating starter templates & verified test suite…'),
      1350
    );

    try {
      const problem = await apiClient.analyzeProblem(
        rawText.trim(),
        customTitle.trim() || undefined,
        geminiApiKey || undefined
      );
      onProblemCreated(problem);
    } catch (err: any) {
      setError(err.message || 'Failed to analyze and generate practice page.');
    } finally {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      setIsAnalyzing(false);
      setLoadingStage('');
    }
  };

  const handleGenerate = async () => {
    if (!customTitle.trim() && !rawText.trim()) {
      setError('Enter a problem name or paste a full problem statement.');
      return;
    }

    const candidate = inferTitleCandidate().toLowerCase();
    if (candidate) {
      const match = existingCustomProblems.find(
        (p) => p.title.trim().toLowerCase() === candidate
      );
      if (match) {
        setDuplicateMatch(match);
        return;
      }
    }

    await runGenerate();
  };

  const handleClear = () => {
    setCustomTitle('');
    setRawText('');
    setError('');
  };

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-7 w-full space-y-7">
      {/* Main Big Glass Card */}
      <section className="cc-card cc-card-xl p-6 sm:p-8 space-y-6">
        {/* Card Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2.5">
            <span
              className="cc-tiny-badge px-3.5 py-1.5"
              style={{
                background: 'var(--gradient-primary)',
                color: 'var(--on-primary)',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI PROBLEM CONVERSION</span>
            </span>

            <h1
              className="text-2xl sm:text-3xl font-extrabold tracking-tight"
              style={{ color: 'var(--text)' }}
            >
              Add Your Own Problem
            </h1>

            <p className="text-sm leading-relaxed max-w-3xl" style={{ color: 'var(--text-muted)' }}>
              Enter just a problem name in{' '}
              <strong style={{ color: 'var(--text)' }}>Quick mode</strong> or paste a full question in{' '}
              <strong style={{ color: 'var(--text)' }}>Detailed mode</strong>. Code&amp;Case builds
              beginner explanations, starter code in Python, Java, C++, and C, and verified sample and hidden test cases.
            </p>
          </div>

          <span
            className="cc-tiny-badge px-3.5 py-1.5 border"
            style={{
              background: 'var(--primary-soft)',
              color: 'var(--primary)',
              borderColor: 'var(--border)',
            }}
          >
            4 LANGUAGES • AUTO JUDGE
          </span>
        </div>

        {/* Example Chips */}
        <div
          className="flex flex-wrap items-center gap-2 pt-4 border-t"
          style={{ borderColor: 'var(--border)' }}
        >
          <span
            className="text-xs font-bold flex items-center gap-1.5 mr-1"
            style={{ color: 'var(--text)' }}
          >
            <Zap className="w-4 h-4" style={{ color: 'var(--primary)' }} />
            <span>Try an example:</span>
          </span>
          {quickExamples.map((ex, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setCustomTitle(ex.title);
                setRawText(ex.text);
                setError('');
              }}
              className="cc-btn cc-btn-secondary cc-btn-sm"
            >
              <span>{ex.label}</span>
            </button>
          ))}
        </div>

        {/* Quick Mode Input */}
        <div className="space-y-2">
          <label
            htmlFor="quick-problem-name"
            className="block text-sm font-bold"
            style={{ color: 'var(--text)' }}
          >
            Quick mode: type a problem name
          </label>
          <input
            id="quick-problem-name"
            type="text"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder='e.g. "prime number", "two sum", "reverse a linked list"...'
            className="cc-input w-full h-12 px-5 rounded-full text-sm"
          />
          <p className="text-xs pl-2" style={{ color: 'var(--text-muted)' }}>
            Leave the statement below blank to auto-generate the full problem, edge cases, and starter templates from the title.
          </p>
        </div>

        {/* Soft OR Divider Pill */}
        <div className="relative flex items-center py-1" role="separator" aria-label="or">
          <div className="flex-grow border-t" style={{ borderColor: 'var(--border)' }} />
          <span
            className="mx-4 px-4 py-1 rounded-full text-xs font-bold border"
            style={{
              background: 'var(--primary-soft)',
              color: 'var(--primary)',
              borderColor: 'var(--border)',
            }}
          >
            OR
          </span>
          <div className="flex-grow border-t" style={{ borderColor: 'var(--border)' }} />
        </div>

        {/* Detailed Mode Textarea */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="detailed-problem-statement"
              className="block text-sm font-bold"
              style={{ color: 'var(--text)' }}
            >
              Detailed mode: paste the full problem statement{' '}
              <span className="font-normal text-xs" style={{ color: 'var(--text-muted)' }}>
                (optional)
              </span>
            </label>
            <span className="text-xs font-medium tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {rawText.length} characters
            </span>
          </div>
          <textarea
            id="detailed-problem-statement"
            rows={9}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={`Paste your complete coding problem here (optional if you entered a problem name above)...\nYou can include:\n- Question description copied from any document or platform\n- Input and output specifications (or let AI infer them)\n- Constraints (e.g. 1 <= N <= 10^5)\n- Sample inputs and outputs (or let AI generate them)`}
            className="cc-input w-full p-5 rounded-[20px] text-sm leading-relaxed resize-y"
          />
        </div>

        {/* Notice / Error Banner */}
        {error && (
          <div
            role="alert"
            className="p-4 rounded-[20px] border text-sm flex flex-wrap items-center justify-between gap-3"
            style={{
              background: 'var(--danger-soft)',
              borderColor: 'rgba(242, 120, 58, 0.45)',
              color: 'var(--danger-text)',
            }}
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="w-5 h-5 flex-shrink-0 mt-0.5"
                style={{ color: 'var(--danger)' }}
              />
              <div>
                <strong className="font-bold">Notice:</strong> {error}
              </div>
            </div>
            {(customTitle.trim() || rawText.trim()) && (
              <button
                type="button"
                onClick={handleGenerate}
                className="cc-btn cc-btn-secondary cc-btn-sm"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {/* Loading Stage Banner */}
        {isAnalyzing && (
          <div
            className="p-4 rounded-[20px] border space-y-2.5"
            style={{
              background: 'var(--primary-soft)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div
              className="flex items-center justify-between text-xs font-bold"
              style={{ color: 'var(--text)' }}
            >
              <span className="flex items-center gap-2">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full animate-ping"
                  style={{ background: 'var(--primary)' }}
                />
                <span>{loadingStage || 'Understanding your problem…'}</span>
              </span>
              <span style={{ color: 'var(--primary)' }}>Processing</span>
            </div>
            <div
              className="w-full h-2.5 rounded-full overflow-hidden"
              style={{ background: 'var(--surface-solid)' }}
            >
              <div
                className="h-full rounded-full animate-pulse w-3/4"
                style={{ background: 'var(--gradient-primary)' }}
              />
            </div>
          </div>
        )}

        {/* Bottom Actions */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t"
          style={{ borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={handleClear}
            disabled={isAnalyzing || (!rawText && !customTitle)}
            className="cc-btn cc-btn-secondary cc-btn-md"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={isAnalyzing}
            className="cc-btn cc-btn-primary cc-btn-lg"
          >
            <Sparkles className="w-4 h-4" />
            <span>{isAnalyzing ? 'Understanding your problem…' : 'Generate practice page'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Three Soft Raised Info Tiles Below */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="cc-tile p-5 space-y-2.5">
          <div
            className="w-10 h-10 rounded-2xl flex items-center justify-center"
            style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
          >
            <Cpu className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-base" style={{ color: 'var(--text)' }}>
            Title or full statement
          </h3>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Type a topic name or paste any contest question—Code&amp;Case builds formats, constraints, and beginner-friendly explanations.
          </p>
        </div>

        <div className="cc-tile p-5 space-y-2.5">
          <div
            className="w-10 h-10 rounded-2xl flex items-center justify-center"
            style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
          >
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-base" style={{ color: 'var(--text)' }}>
            Verified auto tests
          </h3>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Generates public samples and hidden edge cases, automatically verified against working reference implementations.
          </p>
        </div>

        <div className="cc-tile p-5 space-y-2.5">
          <div
            className="w-10 h-10 rounded-2xl flex items-center justify-center"
            style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-base" style={{ color: 'var(--text)' }}>
            Secure solution vault
          </h3>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Reference solutions stay protected on the server until your submitted code passes 100% of required test cases.
          </p>
        </div>
      </section>

      {/* Duplicate Title Glass Modal */}
      {duplicateMatch && (
        <div
          className="cc-scrim-enter fixed inset-0 z-[70] flex items-center justify-center p-4 backdrop-blur-md"
          style={{ background: 'var(--scrim)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="dup-dialog-title"
          onClick={() => setDuplicateMatch(null)}
        >
          <div
            className="cc-modal-enter cc-card w-full max-w-md overflow-hidden"
            style={{ background: 'var(--surface-elevated)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="w-8 h-8 rounded-full flex items-center justify-center"
                  style={{ background: 'var(--warning-soft)', color: 'var(--warning-text)' }}
                >
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <h2 id="dup-dialog-title" className="font-bold text-base" style={{ color: 'var(--text)' }}>
                  Problem already exists
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDuplicateMatch(null)}
                aria-label="Close duplicate dialog"
                className="cc-btn cc-btn-ghost cc-btn-icon-sm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              A problem titled{' '}
              <strong style={{ color: 'var(--text)' }}>&quot;{duplicateMatch.title}&quot;</strong> is
              already saved in My Problems. Would you like to open it or create another copy?
            </div>

            <div
              className="px-6 py-4 border-t flex flex-wrap items-center justify-end gap-2.5"
              style={{ borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => {
                  const existing = duplicateMatch;
                  setDuplicateMatch(null);
                  onOpenExistingProblem(existing);
                }}
                className="cc-btn cc-btn-primary cc-btn-sm"
              >
                <FolderOpen className="w-4 h-4" />
                <span>Open existing</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDuplicateMatch(null);
                  runGenerate();
                }}
                className="cc-btn cc-btn-secondary cc-btn-sm"
              >
                <span>Create another anyway</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
