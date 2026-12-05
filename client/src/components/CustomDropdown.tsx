import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
}

interface CustomDropdownProps<T extends string = string> {
  value: T;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  prefixLabel?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  triggerClassName?: string;
}

export function CustomDropdown<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  prefixLabel,
  size = 'sm',
  align = 'left',
  triggerClassName = '',
}: CustomDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(
      0,
      options.findIndex((o) => o.value === value)
    )
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();

  useEffect(() => {
    const idx = options.findIndex((o) => o.value === value);
    if (idx >= 0) setActiveIndex(idx);
  }, [value, options]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const selectedOption = options.find((o) => o.value === value) || options[0];

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setOpen(true);
        const currentIdx = Math.max(
          0,
          options.findIndex((o) => o.value === value)
        );
        setActiveIndex(currentIdx);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const chosen = options[activeIndex];
      if (chosen) {
        onChange(chosen.value);
      }
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative inline-block" onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((v) => !v)}
        className={`cc-btn cc-btn-secondary ${
          size === 'md' ? 'cc-btn-md' : 'cc-btn-sm'
        } ${prefixLabel ? 'pl-1.5 pr-3' : 'px-3.5'} ${triggerClassName}`}
      >
        {prefixLabel && (
          <span
            className="h-6 px-2.5 rounded-full text-[11px] font-bold tracking-wider uppercase inline-flex items-center"
            style={{
              background: '#3A1A22',
              color: '#FBEAEC',
            }}
          >
            {prefixLabel}
          </span>
        )}
        <span className="truncate font-semibold" style={{ color: 'var(--text)' }}>
          {selectedOption?.label}
        </span>
        <ChevronDown
          className={`w-4 h-4 flex-shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          style={{ color: 'var(--primary)' }}
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={`cc-modal-enter absolute z-50 mt-2 min-w-[180px] max-h-72 overflow-y-auto p-1.5 rounded-2xl border shadow-lg ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          style={{
            background: 'var(--surface-elevated)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === activeIndex;
            return (
              <li
                key={opt.value}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-medium cursor-pointer transition-colors"
                style={{
                  background: isSelected || isHighlighted ? 'var(--primary-soft)' : 'transparent',
                  color: isSelected ? 'var(--primary)' : 'var(--text)',
                }}
              >
                <span className={isSelected ? 'font-bold' : ''}>{opt.label}</span>
                {isSelected && (
                  <Check className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--primary)' }} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
