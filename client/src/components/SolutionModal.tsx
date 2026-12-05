import React, { useEffect, useState } from 'react';
import { X, Lock, CheckCircle2, Copy, BookOpen, Lightbulb, Check } from 'lucide-react';
import { Language } from '../types';

interface SolutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  isUnlocked: boolean;
  solutionCode: string;
  explanation: string;
  language: Language;
  totalTests: number;
  passedTests: number;
}

export const SolutionModal: React.FC<SolutionModalProps> = ({
  isOpen,
  onClose,
  isUnlocked,
  solutionCode,
  explanation,
  language,
  totalTests,
  passedTests,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = () => {
    if (!solutionCode) return;
    navigator.clipboard.writeText(solutionCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="cc-scrim-enter fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md select-none"
      style={{ background: 'var(--scrim)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Reference Solution"
      onClick={onClose}
    >
      <div
        className="cc-modal-enter cc-card w-full max-w-3xl flex flex-col max-h-[90vh] overflow-hidden"
        style={{ background: 'var(--surface-elevated)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-6 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-2xl flex items-center justify-center"
              style={{
                background: 'var(--primary-soft)',
                color: 'var(--primary)',
              }}
            >
              <Lightbulb className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-base flex items-center gap-2.5 flex-wrap">
                <span>Reference solution &amp; walkthrough</span>
                {isUnlocked ? (
                  <span
                    className="text-[11px] rounded-full px-2.5 py-0.5 inline-flex items-center gap-1 font-bold"
                    style={{
                      background: 'var(--success-soft)',
                      color: 'var(--success-text)',
                    }}
                  >
                    <Check className="w-3 h-3" />
                    <span>Unlocked</span>
                  </span>
                ) : (
                  <span
                    className="text-[11px] rounded-full px-2.5 py-0.5 inline-flex items-center gap-1 font-bold"
                    style={{
                      background: 'var(--danger-soft)',
                      color: 'var(--danger-text)',
                    }}
                  >
                    <Lock className="w-3 h-3" />
                    <span>Locked</span>
                  </span>
                )}
              </h2>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Language: <strong className="uppercase">{language}</strong>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close solution modal"
            className="cc-btn cc-btn-ghost cc-btn-icon-sm"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {isUnlocked ? (
            <div className="space-y-5">
              <div
                className="p-4 rounded-[20px] border flex flex-wrap items-center justify-between gap-3 text-xs"
                style={{
                  background: 'var(--success-soft)',
                  borderColor: 'rgba(52, 211, 168, 0.45)',
                  color: 'var(--success-text)',
                }}
              >
                <span className="flex items-center gap-2 font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>All {totalTests} tests verified — solution unlocked</span>
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="cc-btn cc-btn-secondary cc-btn-sm"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copied ? 'Copied' : 'Copy code'}</span>
                </button>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                  Verified reference implementation ({language})
                </div>
                <div
                  className="rounded-[20px] border p-4 overflow-x-auto text-xs font-code leading-relaxed"
                  style={{
                    background: 'var(--editor)',
                    borderColor: 'var(--editor-border)',
                    color: 'var(--editor-text)',
                  }}
                >
                  <pre className="whitespace-pre-wrap">{solutionCode}</pre>
                </div>
              </div>

              {explanation && (
                <div className="cc-tile p-4 space-y-2">
                  <h4 className="font-bold text-xs flex items-center gap-2">
                    <BookOpen className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                    <span>Algorithmic explanation &amp; walkthrough</span>
                  </h4>
                  <div className="text-xs leading-relaxed whitespace-pre-line" style={{ color: 'var(--text-muted)' }}>
                    {explanation}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-8 space-y-4">
              <div
                className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center border"
                style={{
                  background: 'var(--primary-soft)',
                  borderColor: 'var(--border)',
                }}
              >
                <Lock className="w-8 h-8" style={{ color: 'var(--primary)' }} />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-extrabold text-lg">Reference solution is locked</h3>
                <p className="text-sm max-w-md mx-auto leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  To protect learning integrity, the reference solution stays securely on the server until your code passes 100% of required tests.
                </p>
              </div>
              <div
                className="inline-block px-4 py-2 rounded-full border text-xs font-semibold"
                style={{
                  background: 'var(--surface-subtle)',
                  borderColor: 'var(--border)',
                }}
              >
                Current progress:{' '}
                <strong style={{ color: 'var(--danger)' }}>{passedTests}</strong> of{' '}
                <strong>{totalTests}</strong> tests passed
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="cc-btn cc-btn-primary cc-btn-md"
                >
                  Return to practice
                </button>
              </div>
            </div>
          )}
        </div>

        <div
          className="px-6 py-4 border-t flex items-center justify-end"
          style={{ borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="cc-btn cc-btn-secondary cc-btn-sm"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
