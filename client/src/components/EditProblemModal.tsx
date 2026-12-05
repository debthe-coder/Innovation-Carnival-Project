import React, { useState } from 'react';
import { X, Save, AlertTriangle } from 'lucide-react';
import { apiClient } from '../api/client';
import { Difficulty, PublicProblem } from '../types';
import { CustomDropdown, DropdownOption } from './CustomDropdown';

interface EditProblemModalProps {
  isOpen: boolean;
  onClose: () => void;
  problem: PublicProblem;
  onSave: (updated: PublicProblem) => void;
}

const DIFFICULTY_OPTIONS: DropdownOption<Difficulty>[] = [
  { value: 'Easy', label: 'Easy' },
  { value: 'Medium', label: 'Medium' },
  { value: 'Hard', label: 'Hard' },
];

export const EditProblemModal: React.FC<EditProblemModalProps> = ({
  isOpen,
  onClose,
  problem,
  onSave,
}) => {
  const [title, setTitle] = useState(problem.title);
  const [difficulty, setDifficulty] = useState<Difficulty>(problem.difficulty);
  const [explanation, setExplanation] = useState(problem.explanation || '');
  const [statement, setStatement] = useState(problem.normalizedStatement);
  const [inputFormat, setInputFormat] = useState(problem.inputFormat);
  const [outputFormat, setOutputFormat] = useState(problem.outputFormat);
  const [constraintsText, setConstraintsText] = useState((problem.constraints || []).join('\n'));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  if (!isOpen) return null;

  const handleSave = async () => {
    setSaving(true);
    setSaveError('');
    try {
      const updatedPayload: PublicProblem = {
        ...problem,
        title,
        difficulty,
        explanation,
        normalizedStatement: statement,
        inputFormat,
        outputFormat,
        constraints: constraintsText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        updatedAt: new Date().toISOString(),
      };
      const saved = await apiClient.saveProblem(updatedPayload);
      onSave(saved);
      onClose();
    } catch (err: any) {
      setSaveError(err.message || 'Failed to save problem');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="cc-scrim-enter fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md select-none"
      style={{ background: 'var(--scrim)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Review and Edit Problem Structure"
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
          <h2 className="font-bold text-base">Review &amp; edit problem structure</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit modal"
            className="cc-btn cc-btn-ghost cc-btn-icon-sm"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
          {problem.originalStatement && (
            <div className="cc-tile-subtle p-3.5">
              <div className="text-[11px] font-bold mb-1" style={{ color: 'var(--text-muted)' }}>
                Original submitted input
              </div>
              <p className="text-xs whitespace-pre-wrap" style={{ color: 'var(--text-muted)' }}>
                {problem.originalStatement}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block font-bold" style={{ color: 'var(--text-muted)' }}>
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="cc-input w-full px-4 py-2 rounded-full text-xs font-medium"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block font-bold" style={{ color: 'var(--text-muted)' }}>
                Difficulty
              </label>
              <CustomDropdown<Difficulty>
                value={difficulty}
                options={DIFFICULTY_OPTIONS}
                onChange={setDifficulty}
                ariaLabel="Difficulty level"
                size="sm"
                align="left"
                triggerClassName="w-full justify-between"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-bold" style={{ color: 'var(--text-muted)' }}>
              Beginner explanation
            </label>
            <textarea
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              className="cc-input w-full p-3.5 rounded-[20px] text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-bold" style={{ color: 'var(--text-muted)' }}>
              Normalized statement
            </label>
            <textarea
              rows={5}
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              className="cc-input w-full p-3.5 rounded-[20px] text-xs leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block font-bold" style={{ color: 'var(--text-muted)' }}>
                Input format
              </label>
              <textarea
                rows={3}
                value={inputFormat}
                onChange={(e) => setInputFormat(e.target.value)}
                className="cc-input w-full p-3.5 rounded-[20px] text-xs font-code"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block font-bold" style={{ color: 'var(--text-muted)' }}>
                Output format
              </label>
              <textarea
                rows={3}
                value={outputFormat}
                onChange={(e) => setOutputFormat(e.target.value)}
                className="cc-input w-full p-3.5 rounded-[20px] text-xs font-code"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-bold" style={{ color: 'var(--text-muted)' }}>
              Constraints (one per line)
            </label>
            <textarea
              rows={3}
              value={constraintsText}
              onChange={(e) => setConstraintsText(e.target.value)}
              className="cc-input w-full p-3.5 rounded-[20px] text-xs font-code"
            />
          </div>

          {saveError && (
            <div
              className="p-3 rounded-2xl border flex items-center gap-2 text-xs"
              style={{
                background: 'var(--danger-soft)',
                borderColor: 'rgba(242, 120, 58, 0.45)',
                color: 'var(--danger-text)',
              }}
            >
              <AlertTriangle className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--danger)' }} />
              <span>{saveError}</span>
            </div>
          )}
        </div>

        <div
          className="px-6 py-4 border-t flex items-center justify-end gap-2.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="cc-btn cc-btn-secondary cc-btn-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="cc-btn cc-btn-primary cc-btn-sm"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save changes'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
