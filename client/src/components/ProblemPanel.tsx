import React, { useEffect, useRef, useState } from 'react';
import {
  Edit3,
  Plus,
  Lightbulb,
  CheckCircle2,
  Star,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  Trophy,
  Info,
  FileText,
  StickyNote,
  Trash2,
  Eye,
  Pencil,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { PublicProblem } from '../types';
import { apiClient } from '../api/client';
import { getLocalNote, saveLocalNote } from '../utils/timerStorage';
import { ConfirmModal } from './ConfirmModal';

interface ProblemPanelProps {
  problem: PublicProblem;
  onEditClick: () => void;
  onNewProblemClick: () => void;
  isBookmarked: boolean;
  onToggleBookmark: (problemId: string) => void;
  isDailyChallenge?: boolean;
  onNoteChanged?: (problemId: string, hasNote: boolean) => void;
}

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

function renderBasicMarkdown(md: string): React.ReactNode {
  if (!md.trim()) {
    return (
      <p className="text-sm italic" style={{ color: 'var(--text-muted)' }}>
        No notes yet. Switch to Write to record key ideas, edge cases, or complexity notes.
      </p>
    );
  }

  const lines = md.split('\n');
  const elements: React.ReactNode[] = [];
  let listItems: string[] = [];

  const formatInline = (text: string): React.ReactNode[] => {
    const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="font-bold" style={{ color: 'var(--text)' }}>
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={i}
            className="px-1.5 py-0.5 rounded-md font-code text-xs"
            style={{
              background: 'var(--primary-soft)',
              color: 'var(--primary)',
            }}
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return part;
    });
  };

  const flushList = (keyPrefix: number) => {
    if (listItems.length === 0) return;
    elements.push(
      <ul key={`list-${keyPrefix}`} className="list-disc pl-5 space-y-1 text-sm">
        {listItems.map((item, idx) => (
          <li key={idx}>{formatInline(item)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      listItems.push(trimmed.slice(2));
      return;
    }
    flushList(idx);
    if (!trimmed) {
      elements.push(<div key={`sp-${idx}`} className="h-2" />);
    } else if (trimmed.startsWith('### ')) {
      elements.push(
        <h4 key={`h-${idx}`} className="font-bold text-sm mt-2">
          {formatInline(trimmed.slice(4))}
        </h4>
      );
    } else if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
      const content = trimmed.replace(/^#+\s*/, '');
      elements.push(
        <h3 key={`h-${idx}`} className="font-bold text-base mt-2">
          {formatInline(content)}
        </h3>
      );
    } else {
      elements.push(
        <p key={`p-${idx}`} className="text-sm leading-relaxed">
          {formatInline(rawLine)}
        </p>
      );
    }
  });
  flushList(lines.length + 1);

  return <div className="space-y-1.5">{elements}</div>;
}

export const ProblemPanel: React.FC<ProblemPanelProps> = ({
  problem,
  onEditClick,
  onNewProblemClick,
  isBookmarked,
  onToggleBookmark,
  isDailyChallenge = false,
  onNoteChanged,
}) => {
  const [leftTab, setLeftTab] = useState<'problem' | 'notes'>('problem');
  const [showHint, setShowHint] = useState(false);

  const [noteText, setNoteText] = useState(() => getLocalNote(problem.id));
  const [noteMode, setNoteMode] = useState<'write' | 'preview'>('write');
  const [noteSaveStatus, setNoteSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [confirmClearNotes, setConfirmClearNotes] = useState(false);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    const local = getLocalNote(problem.id);
    setNoteText(local);
    setNoteSaveStatus('saved');
    setNoteMode('write');

    apiClient.getNote(problem.id).then((remote) => {
      if (!active) return;
      if (!local && remote) {
        setNoteText(remote);
        saveLocalNote(problem.id, remote);
        onNoteChanged?.(problem.id, Boolean(remote.trim()));
      }
    });

    return () => {
      active = false;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [problem.id]);

  const handleNoteChange = (next: string) => {
    setNoteText(next);
    setNoteSaveStatus('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);

    saveTimerRef.current = window.setTimeout(() => {
      saveLocalNote(problem.id, next);
      onNoteChanged?.(problem.id, Boolean(next.trim()));
      apiClient
        .saveNote(problem.id, next)
        .finally(() => setNoteSaveStatus('saved'));
    }, 500);
  };

  const handleConfirmClearNotes = () => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    setNoteText('');
    saveLocalNote(problem.id, '');
    onNoteChanged?.(problem.id, false);
    apiClient.saveNote(problem.id, '').finally(() => setNoteSaveStatus('saved'));
    setConfirmClearNotes(false);
  };

  const hintText = problem.topics?.length
    ? `Focus on ${problem.topics.join(' and ')} patterns. Read the input format carefully and test boundary cases (minimum, zero/negative if allowed, and duplicates) using Sample test.`
    : 'Break the problem into small steps: parse STDIN cleanly, handle edge cases first, and verify with custom inputs before submitting.';

  return (
    <div className="cc-card h-full flex flex-col overflow-hidden">
      {/* Top Bar: Tags + Problem/Notes Pill Tabs + Star/Edit/New Problem */}
      <div
        className="px-5 py-4 border-b space-y-3 flex-shrink-0"
        style={{ borderColor: 'var(--border)' }}
      >
        {/* Soft Pill Chips */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
            style={diffChipStyle(problem.difficulty)}
          >
            {problem.difficulty === 'Hard' && <AlertTriangle className="w-3 h-3" />}
            {problem.difficulty}
          </span>

          {isDailyChallenge && (
            <span
              className="cc-tiny-badge px-2.5 py-0.5"
              style={{
                background: 'var(--gradient-primary)',
                color: 'var(--on-primary)',
              }}
            >
              <Trophy className="w-3 h-3" />
              <span>DAILY CHALLENGE</span>
            </span>
          )}

          {problem.generatedFromTitle && (
            <span
              className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-transparent"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--primary)',
              }}
            >
              AI-generated
            </span>
          )}

          {problem.isCustom && !problem.generatedFromTitle && (
            <span
              className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
              style={{
                background: 'var(--primary-soft)',
                color: 'var(--primary)',
                borderColor: 'var(--border)',
              }}
            >
              Custom
            </span>
          )}

          {problem.topics?.map((topic, idx) => (
            <span
              key={idx}
              className="px-2.5 py-0.5 rounded-full text-[11px] font-medium border"
              style={{
                background: 'var(--surface-solid)',
                color: 'var(--text-muted)',
                borderColor: 'var(--border)',
              }}
            >
              #{topic}
            </span>
          ))}
        </div>

        {/* Actions + Pill Tabs Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2" role="tablist" aria-label="Problem workspace tabs">
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === 'problem'}
              onClick={() => setLeftTab('problem')}
              className={`cc-btn cc-btn-sm ${
                leftTab === 'problem' ? 'cc-btn-primary' : 'cc-btn-secondary'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Problem</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={leftTab === 'notes'}
              onClick={() => setLeftTab('notes')}
              className={`cc-btn cc-btn-sm ${
                leftTab === 'notes' ? 'cc-btn-primary' : 'cc-btn-secondary'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5" />
              <span>Notes</span>
              {noteText.trim().length > 0 && (
                <span
                  className="w-2 h-2 rounded-full"
                  style={{
                    background: leftTab === 'notes' ? 'var(--warning)' : 'var(--primary)',
                  }}
                  aria-label="Has saved notes"
                />
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleBookmark(problem.id)}
              aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark problem'}
              title={isBookmarked ? 'Remove bookmark' : 'Bookmark problem'}
              className="cc-btn cc-btn-ghost cc-btn-icon-sm"
            >
              <Star
                className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`}
                style={{ color: isBookmarked ? 'var(--warning)' : 'var(--primary)' }}
              />
            </button>

            <button
              type="button"
              onClick={onEditClick}
              className="cc-btn cc-btn-secondary cc-btn-sm"
              title="Edit title, description, constraints or examples"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              onClick={onNewProblemClick}
              className="cc-btn cc-btn-secondary cc-btn-sm"
              title="Create or paste a new problem"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New problem</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tab Body */}
      {leftTab === 'problem' ? (
        <div className="p-5 overflow-y-auto space-y-5 flex-1" style={{ color: 'var(--text)' }}>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              {problem.title}
            </h1>
            {problem.generatedFromTitle && (
              <p
                className="text-xs mt-1.5 flex items-center gap-1.5"
                style={{ color: 'var(--text-muted)' }}
              >
                <Info className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'var(--primary)' }} />
                <span>Generated automatically from title — click Edit to customize requirements or examples.</span>
              </p>
            )}
          </div>

          {/* Beginner Explanation Soft Blush Callout */}
          {problem.explanation && (
            <div
              className="p-4 rounded-[20px] border space-y-1.5"
              style={{
                background: 'var(--primary-soft)',
                borderColor: 'var(--border)',
              }}
            >
              <div
                className="flex items-center gap-1.5 font-bold text-xs"
                style={{ color: 'var(--primary)' }}
              >
                <Lightbulb className="w-4 h-4" />
                <span>Beginner explanation</span>
              </div>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text)' }}>
                {problem.explanation}
              </p>
            </div>
          )}

          {/* Collapsible Hint */}
          <div className="cc-tile-subtle overflow-hidden">
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold transition-colors hover:opacity-85"
              style={{ color: 'var(--text)' }}
            >
              <span className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                <span>Need a hint?</span>
              </span>
              {showHint ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
            {showHint && (
              <div
                className="px-4 pb-3.5 pt-2.5 text-xs leading-relaxed border-t"
                style={{
                  borderColor: 'var(--border)',
                  color: 'var(--text-muted)',
                }}
              >
                {hintText}
              </div>
            )}
          </div>

          {/* Problem Description */}
          <div className="space-y-2">
            <h2 className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
              Problem description
            </h2>
            <div
              className="cc-tile-subtle p-4 text-sm leading-relaxed whitespace-pre-line"
              style={{ color: 'var(--text)' }}
            >
              {problem.normalizedStatement}
            </div>
          </div>

          {/* Input / Output Formats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="cc-tile p-4 space-y-1.5">
              <h3 className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                Input format
              </h3>
              <div className="text-xs font-code leading-relaxed whitespace-pre-line">
                {problem.inputFormat || 'Read from standard input.'}
              </div>
            </div>
            <div className="cc-tile p-4 space-y-1.5">
              <h3 className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                Output format
              </h3>
              <div className="text-xs font-code leading-relaxed whitespace-pre-line">
                {problem.outputFormat || 'Print to standard output.'}
              </div>
            </div>
          </div>

          {/* Constraints */}
          {problem.constraints && problem.constraints.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                Constraints
              </h3>
              <ul className="cc-tile p-4 space-y-1.5">
                {problem.constraints.map((c, idx) => (
                  <li key={idx} className="text-xs font-code flex items-start gap-2">
                    <span className="font-bold" style={{ color: 'var(--primary)' }}>•</span>
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Examples */}
          {problem.examples && problem.examples.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                  Examples &amp; sample cases
                </h3>
                <span
                  className="text-[11px] rounded-full px-2.5 py-0.5 font-semibold"
                  style={{
                    background: 'var(--primary-soft)',
                    color: 'var(--primary)',
                  }}
                >
                  {problem.examples.length} sample cases
                </span>
              </div>
              {problem.examples.map((ex, idx) => (
                <div key={idx} className="cc-tile overflow-hidden">
                  <div
                    className="px-4 py-2 border-b text-xs font-bold flex items-center justify-between"
                    style={{
                      background: 'var(--surface-subtle)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <span>Example {idx + 1}</span>
                    <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                      Public sample
                    </span>
                  </div>
                  <div className="p-4 space-y-2.5 text-xs">
                    <div>
                      <span className="font-semibold block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        Input
                      </span>
                      <pre
                        className="p-2.5 rounded-xl border font-code overflow-x-auto whitespace-pre-wrap"
                        style={{
                          background: 'var(--surface-solid)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        {ex.input}
                      </pre>
                    </div>
                    <div>
                      <span className="font-semibold block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        Expected output
                      </span>
                      <pre
                        className="p-2.5 rounded-xl border font-code font-bold overflow-x-auto whitespace-pre-wrap"
                        style={{
                          background: 'var(--success-soft)',
                          borderColor: 'rgba(52, 211, 168, 0.35)',
                          color: 'var(--success-text)',
                        }}
                      >
                        {ex.output}
                      </pre>
                    </div>
                    {ex.explanation && (
                      <div
                        className="pt-2 text-xs italic border-t"
                        style={{
                          borderColor: 'var(--border)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        <strong className="not-italic" style={{ color: 'var(--text)' }}>
                          Explanation:
                        </strong>{' '}
                        {ex.explanation}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Test Suite Summary */}
          <div
            className="p-3.5 rounded-[20px] border border-dashed flex items-center justify-between text-xs"
            style={{
              background: 'var(--surface-subtle)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--success)' }} />
              <span>
                Configured suite: <strong>{problem.testCases?.length || 8} tests</strong>
              </span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {problem.testCases?.filter((t) => !t.isHidden).length || 2} visible •{' '}
              {problem.testCases?.filter((t) => t.isHidden).length || 6} hidden
            </span>
          </div>
        </div>
      ) : (
        /* Notes Tab */
        <div className="p-5 flex-1 flex flex-col gap-3.5 overflow-y-auto" style={{ color: 'var(--text)' }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-sm">Problem notes</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Supports markdown: <code className="font-code">**bold**</code>,{' '}
                <code className="font-code">- lists</code>,{' '}
                <code className="font-code">`code`</code>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNoteMode('write')}
                className={`cc-btn cc-btn-sm ${
                  noteMode === 'write' ? 'cc-btn-primary' : 'cc-btn-secondary'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Write</span>
              </button>
              <button
                type="button"
                onClick={() => setNoteMode('preview')}
                className={`cc-btn cc-btn-sm ${
                  noteMode === 'preview' ? 'cc-btn-primary' : 'cc-btn-secondary'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview</span>
              </button>
            </div>
          </div>

          {noteMode === 'write' ? (
            <textarea
              value={noteText}
              onChange={(e) => handleNoteChange(e.target.value)}
              aria-label="Problem notes"
              placeholder={`Write your notes for "${problem.title}"...\n\n- Key insight:\n- Edge cases to watch:\n- Time / Space complexity:`}
              className="cc-input flex-1 min-h-[260px] w-full p-4 rounded-[20px] text-sm leading-relaxed resize-none"
            />
          ) : (
            <div className="cc-tile-subtle flex-1 min-h-[260px] p-4 overflow-y-auto">
              {renderBasicMarkdown(noteText)}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <div className="flex items-center gap-3">
              <span
                className="flex items-center gap-1 font-bold"
                style={{ color: 'var(--success-text)' }}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{noteSaveStatus === 'saving' ? 'Saving…' : 'Saved'}</span>
              </span>
              <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {noteText.length} chars
              </span>
            </div>

            <button
              type="button"
              onClick={() => setConfirmClearNotes(true)}
              disabled={!noteText.trim()}
              className="cc-btn cc-btn-danger-ghost cc-btn-sm"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear notes</span>
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmClearNotes}
        title="Clear notes?"
        description={`Clear all saved notes for "${problem.title}"? This cannot be undone.`}
        confirmLabel="Clear notes"
        onConfirm={handleConfirmClearNotes}
        onCancel={() => setConfirmClearNotes(false)}
      />
    </div>
  );
};
