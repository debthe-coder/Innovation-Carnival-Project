import React, { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
}) => {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    cancelRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="cc-scrim-enter fixed inset-0 z-[70] flex items-center justify-center p-4 backdrop-blur-md"
      style={{ background: 'var(--scrim)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={onCancel}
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
              style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            </span>
            <h2 id="confirm-modal-title" className="font-bold text-base" style={{ color: 'var(--text)' }}>
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="cc-btn cc-btn-ghost cc-btn-icon-sm"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {description}
        </div>

        <div
          className="px-6 py-4 border-t flex items-center justify-end gap-2.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="cc-btn cc-btn-secondary cc-btn-sm"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="cc-btn cc-btn-primary cc-btn-sm"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
