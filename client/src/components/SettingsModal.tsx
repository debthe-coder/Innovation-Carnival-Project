import React, { useEffect, useState } from 'react';
import { X, Key, CheckCircle2, Cpu, Shield, Sun, Moon, Settings, Check, Server } from 'lucide-react';
import { ThemeMode } from '../types';
import { resetApiConnectionCache } from '../api/client';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  geminiApiKey: string;
  setGeminiApiKey: (val: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  geminiApiKey,
  setGeminiApiKey,
  theme,
  onToggleTheme,
}) => {
  const [keyInput, setKeyInput] = useState(geminiApiKey);
  const [backendUrlInput, setBackendUrlInput] = useState(
    () => localStorage.getItem('codecase_backend_url') || ''
  );
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setKeyInput(geminiApiKey);
  }, [geminiApiKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = () => {
    setGeminiApiKey(keyInput);
    localStorage.setItem('codecase_gemini_api_key', keyInput);
    const trimmedUrl = backendUrlInput.trim();
    if (trimmedUrl) {
      localStorage.setItem('codecase_backend_url', trimmedUrl);
    } else {
      localStorage.removeItem('codecase_backend_url');
    }
    resetApiConnectionCache();
    setSaved(true);
    window.setTimeout(() => {
      setSaved(false);
      onClose();
    }, 650);
  };

  return (
    <div
      className="cc-scrim-enter fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md select-none"
      style={{ background: 'var(--scrim)' }}
      role="dialog"
      aria-modal="true"
      aria-label="System Settings and Execution Environment"
      onClick={onClose}
    >
      <div
        className="cc-modal-enter cc-card w-full max-w-lg flex flex-col overflow-hidden"
        style={{ background: 'var(--surface-elevated)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-6 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-2xl flex items-center justify-center"
              style={{
                background: 'var(--gradient-primary)',
                color: 'var(--on-primary)',
              }}
            >
              <Settings className="w-4 h-4" />
            </div>
            <h2 className="font-bold text-base">Settings &amp; execution environment</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="cc-btn cc-btn-ghost cc-btn-icon-sm"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs overflow-y-auto">
          <div className="cc-tile p-4 flex items-center justify-between gap-3">
            <div>
              <div className="font-bold text-sm">Appearance theme</div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Soft rose-white light mode or deep wine dark mode
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="cc-btn cc-btn-secondary cc-btn-sm"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4" />
                  <span>Dark</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold flex items-center gap-1.5 text-xs">
                <Key className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
                <span>Google Gemini API key</span>
              </label>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Optional
              </span>
            </div>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="AIzaSy... (leave blank to use built-in offline analyzer)"
              className="cc-input w-full px-4 py-2.5 rounded-full text-xs font-code"
            />
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              If left empty, Code&amp;Case uses its built-in heuristic &amp; algorithmic engine to structure questions and generate verified test suites.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold flex items-center gap-1.5 text-xs">
                <Server className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
                <span>Backend server URL</span>
              </label>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Optional (for static hosting)
              </span>
            </div>
            <input
              type="url"
              value={backendUrlInput}
              onChange={(e) => setBackendUrlInput(e.target.value)}
              placeholder="e.g. http://localhost:3001 or https://your-api.onrender.com"
              className="cc-input w-full px-4 py-2.5 rounded-full text-xs font-code"
            />
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              When hosted statically (e.g. Netlify) with no backend connected, Python runs directly in your browser and Java/C++/C require a connected backend URL.
            </p>
          </div>

          <div className="cc-tile p-4 space-y-3">
            <div className="font-bold flex items-center gap-1.5 text-xs">
              <Cpu className="w-4 h-4" style={{ color: 'var(--success)' }} />
              <span>Verified local sandbox toolchains</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {[
                { label: 'Python', ver: 'Python 3.14' },
                { label: 'Java', ver: 'JDK 26' },
                { label: 'C', ver: 'Apple Clang' },
                { label: 'C++', ver: 'Clang++ 17' },
              ].map((tc) => (
                <div
                  key={tc.label}
                  className="px-3 py-2 rounded-2xl border flex items-center justify-between"
                  style={{
                    background: 'var(--surface-solid)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <span className="font-semibold">{tc.label}</span>
                  <span className="font-bold flex items-center gap-1" style={{ color: 'var(--success-text)' }}>
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{tc.ver}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div
            className="p-3.5 rounded-[20px] border text-xs flex items-start gap-2.5"
            style={{
              background: 'var(--primary-soft)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text)',
            }}
          >
            <Shield className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} />
            <div>
              <strong>Secure sandboxed execution:</strong> All code runs in isolated temporary workspaces with CPU timeouts (5000ms), memory constraints, and cleanup.
            </div>
          </div>
        </div>

        <div
          className="px-6 py-4 border-t flex items-center justify-between"
          style={{ borderColor: 'var(--border)' }}
        >
          <span
            className="text-xs font-bold flex items-center gap-1"
            style={{ color: 'var(--success-text)' }}
          >
            {saved && (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Preferences saved</span>
              </>
            )}
          </span>
          <div className="flex items-center gap-2.5">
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
              className="cc-btn cc-btn-primary cc-btn-sm"
            >
              Save settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
