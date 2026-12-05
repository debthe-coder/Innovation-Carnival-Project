import React from 'react';
import {
  Sparkles,
  Code2,
  BookOpen,
  FolderKanban,
  CheckCircle2,
  Settings,
  Sun,
  Moon,
} from 'lucide-react';
import { Language, NavTab, ThemeMode } from '../types';
import { CustomDropdown, DropdownOption } from './CustomDropdown';

interface NavbarProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  selectedLanguage: Language;
  setSelectedLanguage: (lang: Language) => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  solvedCount: number;
  totalProblems: number;
  userInitial: string;
  userDisplayName: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const LANGUAGE_OPTIONS: DropdownOption<Language>[] = [
  { value: 'python', label: 'Python 3' },
  { value: 'java', label: 'Java 26' },
  { value: 'cpp', label: 'C++ 17' },
  { value: 'c', label: 'C (Clang)' },
];

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  selectedLanguage,
  setSelectedLanguage,
  onOpenSettings,
  onOpenProfile,
  solvedCount,
  totalProblems,
  userInitial,
  userDisplayName,
  theme,
  onToggleTheme,
}) => {
  const navBtnClass = (tab: NavTab) =>
    `cc-btn cc-btn-sm ${activeTab === tab ? 'cc-btn-primary' : 'cc-btn-secondary'}`;

  return (
    <header
      className="sticky top-0 z-40 select-none backdrop-blur-lg"
      style={{
        background: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-[68px] flex items-center justify-between gap-3">
        {/* Left: Cherry Rounded-Square </> Logo (opens Profile) + Static Title/Tagline */}
        <div className="flex items-center gap-3 flex-shrink-0">
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile"
            title="Open profile"
            className="cc-btn cc-btn-primary w-10 h-10 rounded-2xl font-code font-bold text-sm flex-shrink-0"
            style={{ borderRadius: '14px', padding: 0 }}
          >
            &lt;/&gt;
          </button>

          <div className="cursor-default select-none hidden sm:block">
            <div
              className="font-extrabold text-[17px] tracking-tight leading-tight"
              style={{ color: 'var(--text)' }}
            >
              Code&amp;Case
            </div>
            <div
              className="text-[11px] font-medium leading-tight"
              style={{ color: 'var(--text-muted)' }}
            >
              Learn · Practice · Improve
            </div>
          </div>
        </div>

        {/* Centre: Navigation Pills */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 px-0.5 min-w-0"
        >
          <button
            type="button"
            onClick={() => setActiveTab('add')}
            title="Add Your Problem"
            aria-label="Add Your Problem"
            className={navBtnClass('add')}
          >
            <Sparkles className="w-4 h-4 flex-shrink-0" />
            <span className="hidden md:inline">Add Your Problem</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('practice')}
            title="Practice"
            aria-label="Practice"
            className={navBtnClass('practice')}
          >
            <Code2 className="w-4 h-4 flex-shrink-0" />
            <span className="hidden md:inline">Practice</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('library')}
            title="Problem Library"
            aria-label="Problem Library"
            className={navBtnClass('library')}
          >
            <BookOpen className="w-4 h-4 flex-shrink-0" />
            <span className="hidden md:inline">Problem Library</span>
            <span
              className="text-[11px] leading-none rounded-full px-2 py-0.5 font-bold"
              style={
                activeTab === 'library'
                  ? { background: 'rgba(255, 255, 255, 0.24)', color: 'var(--on-primary)' }
                  : { background: 'var(--primary-soft)', color: 'var(--primary)' }
              }
            >
              {totalProblems >= 106 ? '106+' : '100+'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('my-problems')}
            title="My Problems"
            aria-label="My Problems"
            className={navBtnClass('my-problems')}
          >
            <FolderKanban className="w-4 h-4 flex-shrink-0" />
            <span className="hidden md:inline">My Problems</span>
          </button>
        </nav>

        {/* Right: Theme Toggle, Settings, Static Solved Pill, Custom LANG Dropdown, Avatar */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="cc-btn cc-btn-ghost cc-btn-icon"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" style={{ color: 'var(--warning)' }} />
            ) : (
              <Moon className="w-4 h-4" style={{ color: 'var(--primary)' }} />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings & AI configuration"
            aria-label="Settings and AI configuration"
            className="cc-btn cc-btn-ghost cc-btn-icon hidden sm:inline-flex"
          >
            <Settings className="w-4 h-4" style={{ color: 'var(--primary)' }} />
          </button>

          {/* Static Solved Pill */}
          <div
            className="hidden xl:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-[13px] font-semibold cursor-default select-none"
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              boxShadow: 'var(--shadow-sm)',
              color: 'var(--text)',
            }}
            title="Solved problems"
          >
            <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--primary)' }} />
            <span className="font-bold">
              {solvedCount}/{totalProblems}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>Solved</span>
          </div>

          {/* Custom Accessible LANG Dropdown (ONLY language selector in the app) */}
          <CustomDropdown<Language>
            value={selectedLanguage}
            options={LANGUAGE_OPTIONS}
            onChange={setSelectedLanguage}
            ariaLabel="Programming language"
            prefixLabel="LANG"
            size="sm"
            align="right"
          />

          {/* Round Avatar Button (opens Profile) */}
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile"
            title={userDisplayName ? `Open profile (${userDisplayName})` : 'Open profile'}
            className="cc-btn cc-btn-primary cc-btn-icon text-sm font-bold flex-shrink-0"
          >
            {userInitial}
          </button>
        </div>
      </div>
    </header>
  );
};
