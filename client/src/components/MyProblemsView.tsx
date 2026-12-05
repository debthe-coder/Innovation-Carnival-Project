import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderKanban,
  Sparkles,
  Search,
  Check,
  Trash2,
  ArrowRight,
  Download,
  Upload,
  Star,
  AlertTriangle,
  StickyNote,
  CopyMinus,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { PublicProblem, UserProgress } from '../types';
import { ConfirmModal } from './ConfirmModal';

interface MyProblemsViewProps {
  onSelectProblem: (problem: PublicProblem) => void;
  onAddNewClick: () => void;
  solvedMap: Record<string, UserProgress>;
  bookmarks: string[];
  onToggleBookmark: (problemId: string) => void;
  notesMap: Record<string, string>;
  onCustomProblemsChanged?: (problems: PublicProblem[]) => void;
}

const PAGE_SIZE = 20;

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

export const MyProblemsView: React.FC<MyProblemsViewProps> = ({
  onSelectProblem,
  onAddNewClick,
  solvedMap,
  bookmarks,
  onToggleBookmark,
  notesMap,
  onCustomProblemsChanged,
}) => {
  const [problems, setProblems] = useState<PublicProblem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDedupOpen, setConfirmDedupOpen] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const loadCustomProblems = async () => {
    setLoading(true);
    try {
      const res = await apiClient.listProblems({
        search: search.trim() || undefined,
        isCustom: true,
      });
      setProblems(res.problems);
      if (!search.trim()) {
        onCustomProblemsChanged?.(res.problems);
      }
    } catch (err) {
      console.error('Failed to load user problems:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
    loadCustomProblems();
  }, [search]);

  const duplicateIdsToRemove = useMemo(() => {
    const byTitle = new Map<string, PublicProblem[]>();
    for (const p of problems) {
      const key = p.title.trim().toLowerCase();
      const arr = byTitle.get(key) || [];
      arr.push(p);
      byTitle.set(key, arr);
    }
    const toDelete: string[] = [];
    for (const group of byTitle.values()) {
      if (group.length <= 1) continue;
      group.sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime()
      );
      for (let i = 1; i < group.length; i++) {
        toDelete.push(group[i].id);
      }
    }
    return toDelete;
  }, [problems]);

  const handleConfirmRowDelete = async (id: string, title: string) => {
    try {
      await apiClient.deleteProblem(id);
      const updated = problems.filter((p) => p.id !== id);
      setProblems(updated);
      onCustomProblemsChanged?.(updated);
      setStatusMsg(`Deleted "${title}".`);
      setErrorMsg('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Error deleting problem');
    } finally {
      setConfirmDeleteId(null);
    }
  };

  const handleRemoveDuplicates = async () => {
    if (duplicateIdsToRemove.length === 0) {
      setConfirmDedupOpen(false);
      return;
    }
    try {
      await Promise.all(duplicateIdsToRemove.map((id) => apiClient.deleteProblem(id)));
      const deleteSet = new Set(duplicateIdsToRemove);
      const updated = problems.filter((p) => !deleteSet.has(p.id));
      setProblems(updated);
      onCustomProblemsChanged?.(updated);
      setStatusMsg(`Removed ${duplicateIdsToRemove.length} duplicate problem(s), keeping newest.`);
      setErrorMsg('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to remove duplicates');
    } finally {
      setConfirmDedupOpen(false);
    }
  };

  const handleExportCustom = async () => {
    try {
      const data = await apiClient.exportCustomProblems();
      const mergedNotes = { ...(data.notes || {}), ...notesMap };
      const payload = { ...data, notes: mergedNotes };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `codeandcase-my-problems-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg('Exported custom problems and notes JSON.');
      setErrorMsg('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to export problems');
    }
  };

  const handleImportCustom = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const res = await apiClient.importCustomProblems(parsed);
        setStatusMsg(`Imported ${res.importedCount} custom problem(s).`);
        setErrorMsg('');
        loadCustomProblems();
      } catch (err: any) {
        setErrorMsg(err.message || 'Invalid JSON import file');
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  const visibleProblems = problems.slice(0, visibleLimit);

  return (
    <div className="max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-7 space-y-6">
      {/* Header Glass Card */}
      <section className="cc-card p-6 sm:p-7 space-y-5">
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
              <FolderKanban className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1
                  className="text-2xl sm:text-3xl font-extrabold tracking-tight"
                  style={{ color: 'var(--text)' }}
                >
                  My Problems
                </h1>
                <span
                  className="px-3 py-1 rounded-full text-xs font-bold border"
                  style={{
                    background: 'var(--primary-soft)',
                    color: 'var(--primary)',
                    borderColor: 'var(--border)',
                  }}
                >
                  {problems.length} {problems.length === 1 ? 'problem' : 'problems'}
                </span>
              </div>
              <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                Custom questions you created or converted, complete with starter templates, test suites, notes, and drafts
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {duplicateIdsToRemove.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmDedupOpen(true)}
                className="cc-btn cc-btn-secondary cc-btn-md"
                title="Remove duplicate titles, keeping the newest version of each"
              >
                <CopyMinus className="w-4 h-4" />
                <span>Remove duplicates ({duplicateIdsToRemove.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCustom}
              className="cc-btn cc-btn-secondary cc-btn-md"
            >
              <Download className="w-4 h-4" />
              <span>Export</span>
            </button>

            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="cc-btn cc-btn-secondary cc-btn-md"
            >
              <Upload className="w-4 h-4" />
              <span>Import</span>
            </button>

            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportCustom}
              className="hidden"
            />

            <button
              type="button"
              onClick={onAddNewClick}
              className="cc-btn cc-btn-primary cc-btn-md"
            >
              <Sparkles className="w-4 h-4" />
              <span>Add new problem</span>
            </button>
          </div>
        </div>

        {/* Search Pill */}
        <div className="relative">
          <Search
            className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--primary)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your saved problems..."
            className="cc-input w-full h-11 pl-10 pr-4 rounded-full text-sm"
          />
        </div>

        {statusMsg && (
          <div
            className="p-3 rounded-2xl border text-xs font-semibold flex items-center gap-2"
            style={{
              background: 'var(--success-soft)',
              borderColor: 'rgba(52, 211, 168, 0.45)',
              color: 'var(--success-text)',
            }}
          >
            <Check className="w-4 h-4" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div
            className="p-3 rounded-2xl border text-xs font-semibold flex items-center gap-2"
            style={{
              background: 'var(--danger-soft)',
              borderColor: 'rgba(242, 120, 58, 0.45)',
              color: 'var(--danger-text)',
            }}
          >
            <AlertTriangle className="w-4 h-4" style={{ color: 'var(--danger)' }} />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Problem Row Cards */}
      {loading ? (
        <div className="cc-card p-12 text-center space-y-3">
          <div
            className="inline-block w-6 h-6 border-2 border-t-transparent animate-spin rounded-full"
            style={{ borderColor: 'var(--primary)', borderTopColor: 'transparent' }}
          />
          <div className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
            Loading your saved problems...
          </div>
        </div>
      ) : problems.length === 0 ? (
        <div className="cc-card p-12 text-center space-y-4">
          <div
            className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center border"
            style={{
              background: 'var(--primary-soft)',
              color: 'var(--primary)',
              borderColor: 'var(--border)',
            }}
          >
            <FolderKanban className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>
              No saved problems yet
            </h3>
            <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
              Enter a problem name or paste any question in Add Your Problem to generate an interactive practice page.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddNewClick}
            className="cc-btn cc-btn-primary cc-btn-md"
          >
            <Sparkles className="w-4 h-4" />
            <span>Create your first problem</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleProblems.map((prob, idx) => {
            const prog = solvedMap[prob.id];
            const isSolved = prog?.solved;
            const isBookmarked = bookmarks.includes(prob.id);
            const hasNote = Boolean(notesMap[prob.id]?.trim());
            const isConfirmingThis = confirmDeleteId === prob.id;

            return (
              <div
                key={prob.id}
                onClick={() => onSelectProblem(prob)}
                className="cc-row-card px-4 sm:px-5 py-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 cursor-pointer group"
              >
                <div className="flex items-center gap-3.5 flex-1 min-w-0">
                  {/* Ghost Delete in var(--danger), away from Practice */}
                  <div className="relative flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(isConfirmingThis ? null : prob.id)}
                      className="cc-btn cc-btn-danger-ghost cc-btn-icon-sm"
                      title="Delete problem"
                      aria-label={`Delete ${prob.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    {isConfirmingThis && (
                      <div
                        role="dialog"
                        aria-label="Confirm delete"
                        className="cc-modal-enter absolute left-0 top-11 z-30 w-60 p-3.5 rounded-2xl border space-y-3"
                        style={{
                          background: 'var(--surface-elevated)',
                          backdropFilter: 'blur(16px)',
                          borderColor: 'var(--border-strong)',
                          boxShadow: 'var(--shadow-md)',
                        }}
                      >
                        <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text)' }}>
                          <AlertTriangle className="w-4 h-4" style={{ color: 'var(--danger)' }} />
                          <span>Delete this problem?</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleConfirmRowDelete(prob.id, prob.title)}
                            className="cc-btn cc-btn-primary cc-btn-sm flex-1"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="cc-btn cc-btn-secondary cc-btn-sm flex-1"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Number / Mint Solved Circle */}
                  <div className="flex-shrink-0">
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

                      {prob.generatedFromTitle && (
                        <span
                          className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border bg-transparent"
                          style={{
                            borderColor: 'var(--border-strong)',
                            color: 'var(--primary)',
                          }}
                        >
                          AI-generated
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

                {/* Star + Practice */}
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

          {problems.length > visibleLimit && (
            <div className="cc-tile px-5 py-3.5 flex items-center justify-between text-xs font-medium">
              <span style={{ color: 'var(--text-muted)' }}>
                Showing {visibleProblems.length} of {problems.length} problems
              </span>
              <button
                type="button"
                onClick={() => setVisibleLimit((l) => l + PAGE_SIZE)}
                className="cc-btn cc-btn-secondary cc-btn-sm"
              >
                Load more ({Math.min(PAGE_SIZE, problems.length - visibleLimit)})
              </button>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        isOpen={confirmDedupOpen}
        title="Remove Duplicate Problems?"
        description={`Found ${duplicateIdsToRemove.length} older duplicate problem(s) sharing the same title. Keep only the newest version of each title?`}
        confirmLabel="Remove duplicates"
        onConfirm={handleRemoveDuplicates}
        onCancel={() => setConfirmDedupOpen(false)}
      />
    </div>
  );
};
