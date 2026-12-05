import React, { useEffect, useId, useRef, useState } from 'react';
import {
  X,
  Award,
  Info,
  Flame,
  Edit3,
  Check,
  Upload,
  Download,
  RotateCcw,
  Code2,
  Target,
  Calendar,
  Sparkles,
  ArrowRight,
  Clock,
  Zap,
  AlertTriangle,
} from 'lucide-react';
import { PublicProblem, UserProfile, UserProgress } from '../types';
import {
  RANK_RULES,
  computeProfileStats,
  getInitials,
} from '../utils/profileStats';
import { formatDuration } from '../utils/timerStorage';
import { ConfirmModal } from './ConfirmModal';

interface ProfileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  onUpdateProfile: (next: UserProfile) => void;
  progressMap: Record<string, UserProgress>;
  allProblems: PublicProblem[];
  onPracticeProblem: (problemId: string) => void;
  onResetProgress: () => Promise<void>;
  onExportData: () => void;
}

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({
  isOpen,
  onClose,
  profile,
  onUpdateProfile,
  progressMap,
  allProblems,
  onPracticeProblem,
  onResetProgress,
  onExportData,
}) => {
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ringGradId = useId();

  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName);
  const [draftEmail, setDraftEmail] = useState(profile.usernameOrEmail);
  const [draftGoal, setDraftGoal] = useState(profile.dailyGoal);
  const [showRankInfo, setShowRankInfo] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    setDraftName(profile.displayName);
    setDraftEmail(profile.usernameOrEmail);
    setDraftGoal(profile.dailyGoal);
  }, [profile]);

  useEffect(() => {
    if (!isOpen) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmResetOpen) return;
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      prevFocused?.focus();
    };
  }, [isOpen, onClose, confirmResetOpen]);

  if (!isOpen) return null;

  const stats = computeProfileStats(profile, progressMap, allProblems);
  const libraryTotal = Math.max(106, allProblems.filter((p) => !p.isCustom).length);
  const dailyGoal = Math.max(1, profile.dailyGoal || 3);
  const dailyPct = Math.min(100, Math.round((stats.todaySolved / dailyGoal) * 100));
  const ringRadius = 26;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (dailyPct / 100) * ringCirc;

  const handleSaveProfile = () => {
    onUpdateProfile({
      ...profile,
      displayName: draftName.trim(),
      usernameOrEmail: draftEmail.trim(),
      dailyGoal: Math.min(20, Math.max(1, Number(draftGoal) || 3)),
    });
    setIsEditing(false);
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateProfile({ ...profile, avatarDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmReset = async () => {
    setIsResetting(true);
    try {
      await onResetProgress();
      setConfirmResetOpen(false);
    } finally {
      setIsResetting(false);
    }
  };

  const heatmapCellBg = (level: 0 | 1 | 2 | 3 | 4): string => {
    switch (level) {
      case 0:
        return 'var(--heat-0)';
      case 1:
        return 'var(--heat-1)';
      case 2:
        return 'var(--heat-2)';
      case 3:
        return 'var(--heat-3)';
      case 4:
        return 'var(--heat-4)';
    }
  };

  return (
    <>
      <div
        className="cc-scrim-enter fixed inset-0 z-50 backdrop-blur-md flex justify-end"
        style={{ background: 'var(--scrim)' }}
        onClick={onClose}
      >
        <aside
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="User Profile and Progress"
          onClick={(e) => e.stopPropagation()}
          className="cc-drawer-enter w-full sm:max-w-[500px] h-full flex flex-col overflow-hidden backdrop-blur-xl border-l"
          style={{
            background: 'var(--surface-elevated)',
            color: 'var(--text)',
            borderColor: 'var(--border)',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          {/* Cherry Gradient Header: Avatar Initial, Name, Email, Member Since, Edit Profile */}
          <div
            className="px-5 py-4 flex-shrink-0 space-y-3"
            style={{
              background: 'var(--gradient-primary)',
              color: 'var(--on-primary)',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-7 h-7 rounded-xl font-code font-bold text-xs flex items-center justify-center"
                  style={{ background: 'rgba(255, 255, 255, 0.20)', color: 'var(--on-primary)' }}
                >
                  &lt;/&gt;
                </span>
                <span className="font-bold text-sm tracking-tight">Coder profile</span>
              </div>

              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                title="Close profile"
                aria-label="Close profile panel"
                className="cc-btn cc-btn-icon-sm"
                style={{
                  background: 'rgba(255, 255, 255, 0.18)',
                  color: 'var(--on-primary)',
                  border: '1px solid rgba(255, 255, 255, 0.25)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="relative flex-shrink-0">
                  {profile.avatarDataUrl ? (
                    <img
                      src={profile.avatarDataUrl}
                      alt={profile.displayName || 'Coder avatar'}
                      className="w-14 h-14 rounded-full object-cover border-2"
                      style={{ borderColor: 'rgba(255, 255, 255, 0.65)' }}
                    />
                  ) : (
                    <div
                      className="w-14 h-14 rounded-full font-extrabold text-lg flex items-center justify-center border-2"
                      style={{
                        background: 'rgba(255, 255, 255, 0.22)',
                        borderColor: 'rgba(255, 255, 255, 0.50)',
                        color: 'var(--on-primary)',
                      }}
                    >
                      {getInitials(profile.displayName || 'Coder')}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Upload avatar image"
                    aria-label="Upload avatar image"
                    className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center transition-transform hover:scale-105"
                    style={{
                      background: 'var(--surface-solid)',
                      color: 'var(--primary)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    <Upload className="w-3 h-3" />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </div>

                <div className="min-w-0">
                  <h3 className="font-extrabold text-base truncate" style={{ color: 'var(--on-primary)' }}>
                    {profile.displayName ? (
                      profile.displayName
                    ) : (
                      <span className="italic font-normal opacity-80 text-sm">
                        Set your display name
                      </span>
                    )}
                  </h3>
                  <p className="text-xs truncate opacity-90">
                    {profile.usernameOrEmail ? (
                      profile.usernameOrEmail
                    ) : (
                      <span className="italic opacity-75">Add username or email</span>
                    )}
                  </p>
                  <div className="flex items-center gap-1.5 text-[11px] opacity-85 mt-1">
                    <Calendar className="w-3 h-3" />
                    <span>Member since {profile.memberSince}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsEditing((prev) => !prev)}
                className="cc-btn cc-btn-sm flex-shrink-0"
                style={{
                  background: 'rgba(255, 255, 255, 0.20)',
                  color: 'var(--on-primary)',
                  border: '1px solid rgba(255, 255, 255, 0.28)',
                }}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isEditing ? 'Cancel' : 'Edit profile'}</span>
              </button>
            </div>

            {isEditing && (
              <div
                className="p-3.5 rounded-2xl space-y-2.5 text-xs"
                style={{
                  background: 'var(--surface-solid)',
                  color: 'var(--text)',
                }}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-muted)' }}>
                      Display name
                    </label>
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder="e.g. Alex Rivera"
                      className="cc-input w-full px-3 py-1.5 rounded-full text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-muted)' }}>
                      Username or email
                    </label>
                    <input
                      type="text"
                      value={draftEmail}
                      onChange={(e) => setDraftEmail(e.target.value)}
                      placeholder="e.g. alex@university.edu"
                      className="cc-input w-full px-3 py-1.5 rounded-full text-xs"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                      Daily goal:
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={draftGoal}
                      onChange={(e) => setDraftGoal(Number(e.target.value))}
                      className="cc-input w-16 px-2 py-1 rounded-full text-xs text-center"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    className="cc-btn cc-btn-primary cc-btn-sm"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Rank Card (Cherry progress bar, no fake rank #) */}
            <section className="cc-tile p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border"
                  style={{
                    background: 'var(--primary-soft)',
                    color: 'var(--primary)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>{stats.rankRule.tier}</span>
                </span>

                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-sm" style={{ color: 'var(--primary)' }}>
                    {stats.xp} XP
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowRankInfo((v) => !v)}
                    aria-label="Rank and XP rules"
                    title="Rank & XP rules"
                    className="cc-btn cc-btn-ghost cc-btn-icon-sm"
                  >
                    <Info className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                  </button>
                </div>
              </div>

              {showRankInfo && (
                <div className="cc-tile-subtle p-3 text-xs space-y-1.5">
                  <div className="font-bold" style={{ color: 'var(--text)' }}>
                    XP &amp; rank rules
                  </div>
                  <div style={{ color: 'var(--text-muted)' }}>
                    Easy = 10 XP · Medium = 25 XP · Hard = 50 XP · Daily Challenge = +5 Bonus XP
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                    {RANK_RULES.map((r) => (
                      <div
                        key={r.tier}
                        className="flex justify-between px-2.5 py-1 rounded-full border"
                        style={{
                          background: 'var(--surface-solid)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <span className="font-bold">{r.tier}</span>
                        <span style={{ color: 'var(--text-muted)' }}>
                          {r.maxXp ? `${r.minXp}–${r.maxXp}` : `${r.minXp}+`} XP
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div
                  className="w-full h-2.5 rounded-full overflow-hidden"
                  style={{ background: 'var(--primary-soft)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${stats.rankProgressPct}%`,
                      background: 'var(--gradient-primary)',
                    }}
                  />
                </div>
                <div
                  className="flex items-center justify-between text-xs font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>
                    {stats.nextRankRule
                      ? `${stats.xpToNextRank} XP to next rank (${stats.nextRankRule.tier})`
                      : 'Maximum rank tier achieved'}
                  </span>
                  <span className="tabular-nums">{stats.rankProgressPct}%</span>
                </div>
              </div>
            </section>

            {/* Daily Progress Ring (cherry gradient stroke) + Streaks + 7-Day Dots */}
            <section className="cc-tile p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm flex items-center gap-1.5">
                  <Target className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                  <span>Daily progress</span>
                </h3>
                <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <span>Goal:</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    aria-label="Daily goal"
                    value={dailyGoal}
                    onChange={(e) =>
                      onUpdateProfile({
                        ...profile,
                        dailyGoal: Math.min(20, Math.max(1, Number(e.target.value) || 1)),
                      })
                    }
                    className="cc-input w-14 px-2 py-1 rounded-full text-center font-bold text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="relative w-16 h-16 flex-shrink-0 flex items-center justify-center">
                  <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                    <defs>
                      <linearGradient id={ringGradId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
                        <stop stopColor="var(--primary-from)" />
                        <stop offset="1" stopColor="var(--primary-to)" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="32"
                      cy="32"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--primary-soft)"
                      strokeWidth="6"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r={ringRadius}
                      fill="none"
                      stroke={`url(#${ringGradId})`}
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-300"
                    />
                  </svg>
                  <div className="absolute text-center">
                    <div className="text-xs font-extrabold leading-none tabular-nums">
                      {stats.todaySolved}/{dailyGoal}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 flex-1">
                  <div className="cc-tile-subtle p-2.5">
                    <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                      Current streak
                    </div>
                    <div
                      className="text-base font-extrabold flex items-center gap-1 mt-0.5"
                      style={{ color: 'var(--danger)' }}
                    >
                      <Flame className="w-4 h-4 fill-current" />
                      <span>{stats.currentStreak}d</span>
                    </div>
                  </div>
                  <div className="cc-tile-subtle p-2.5">
                    <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                      Longest streak
                    </div>
                    <div
                      className="text-base font-extrabold mt-0.5"
                      style={{ color: 'var(--success-text)' }}
                    >
                      {stats.longestStreak}d
                    </div>
                  </div>
                </div>
              </div>

              {/* 7-Day Activity Dots */}
              <div>
                <div className="text-xs font-semibold mb-2" style={{ color: 'var(--text-muted)' }}>
                  Last 7 days
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {stats.last7Days.map((day) => (
                    <div
                      key={day.date}
                      title={`${day.date}: ${day.count} solved`}
                      className="cc-tile-subtle flex flex-col items-center gap-1.5 p-2 rounded-2xl"
                    >
                      <div
                        className="w-3.5 h-3.5 rounded-full"
                        style={{
                          background:
                            day.count > 0 ? 'var(--gradient-primary)' : 'var(--heat-0)',
                        }}
                      />
                      <span className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {day.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Empty State Banner */}
            {stats.totalSolved === 0 && (
              <section
                className="p-4 rounded-[20px] border border-dashed flex items-center gap-3"
                style={{
                  background: 'var(--primary-soft)',
                  borderColor: 'var(--primary)',
                }}
              >
                <Sparkles className="w-5 h-5 flex-shrink-0" style={{ color: 'var(--primary)' }} />
                <div>
                  <div className="font-bold text-xs" style={{ color: 'var(--text)' }}>
                    Solve your first problem to earn XP
                  </div>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Pass 100% of test cases on any problem to earn XP, build your streak, and unlock ranks.
                  </p>
                </div>
              </section>
            )}

            {/* Stats Tiles (Easy Mint / Medium Golden / Hard Orange-Coral) */}
            <section className="cc-tile p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm flex items-center gap-1.5">
                  <Code2 className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                  <span>Problem stats</span>
                </h3>
                <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {stats.totalSolved} / {libraryTotal}+ solved
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div
                  className="p-3 rounded-2xl border"
                  style={{
                    background: 'var(--success-soft)',
                    borderColor: 'rgba(52, 211, 168, 0.35)',
                  }}
                >
                  <div className="text-[11px] font-bold" style={{ color: 'var(--success-text)' }}>
                    Easy
                  </div>
                  <div className="text-lg font-extrabold mt-0.5 tabular-nums">
                    {stats.byDifficulty.Easy}
                  </div>
                </div>

                <div
                  className="p-3 rounded-2xl border"
                  style={{
                    background: 'var(--warning-soft)',
                    borderColor: 'rgba(245, 194, 66, 0.42)',
                  }}
                >
                  <div className="text-[11px] font-bold" style={{ color: 'var(--warning-text)' }}>
                    Medium
                  </div>
                  <div className="text-lg font-extrabold mt-0.5 tabular-nums">
                    {stats.byDifficulty.Medium}
                  </div>
                </div>

                <div
                  className="p-3 rounded-2xl border"
                  style={{
                    background: 'var(--danger-soft)',
                    borderColor: 'rgba(242, 120, 58, 0.42)',
                  }}
                >
                  <div
                    className="text-[11px] font-bold flex items-center justify-center gap-1"
                    style={{ color: 'var(--danger-text)' }}
                  >
                    <AlertTriangle className="w-3 h-3" />
                    <span>Hard</span>
                  </div>
                  <div className="text-lg font-extrabold mt-0.5 tabular-nums">
                    {stats.byDifficulty.Hard}
                  </div>
                </div>
              </div>

              {/* Average & Fastest Solve Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="cc-tile-subtle p-3 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-muted)' }}>
                    <Clock className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
                    <span>Avg solve time</span>
                  </span>
                  <span className="font-bold font-code tabular-nums">
                    {stats.averageSolveSeconds !== null
                      ? formatDuration(stats.averageSolveSeconds)
                      : '—'}
                  </span>
                </div>

                <div className="cc-tile-subtle p-3 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-muted)' }}>
                    <Zap className="w-3.5 h-3.5" style={{ color: 'var(--success)' }} />
                    <span>Fastest solve</span>
                  </span>
                  <span className="font-bold font-code tabular-nums" style={{ color: 'var(--success-text)' }}>
                    {stats.fastestSolveSeconds !== null
                      ? formatDuration(stats.fastestSolveSeconds)
                      : '—'}
                  </span>
                </div>
              </div>

              {/* Topics Breakdown */}
              {stats.topicStats.length > 0 && (
                <div>
                  <div className="text-xs font-semibold mb-2" style={{ color: 'var(--text-muted)' }}>
                    Topics solved
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {stats.topicStats.slice(0, 6).map((t) => (
                      <span
                        key={t.topic}
                        className="px-2.5 py-1 rounded-full border text-[11px] font-medium"
                        style={{
                          background: 'var(--surface-solid)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        {t.topic}: <strong>{t.count}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Solved Problems */}
              {stats.recentSolved.length > 0 && (
                <div>
                  <div className="text-xs font-semibold mb-2" style={{ color: 'var(--text-muted)' }}>
                    Recent solved problems
                  </div>
                  <div className="space-y-2">
                    {stats.recentSolved.map((ev) => (
                      <div
                        key={ev.problemId}
                        className="cc-tile-subtle flex items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold truncate">{ev.title}</div>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {ev.difficulty} · {ev.language.toUpperCase()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onPracticeProblem(ev.problemId);
                            onClose();
                          }}
                          className="cc-btn cc-btn-primary cc-btn-sm flex-shrink-0"
                        >
                          <span>Practice</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* 12-Week Activity Heatmap in Cherry Shades */}
            <section className="cc-tile p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-sm">12-week activity</span>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Last 84 days
                </span>
              </div>
              <div className="grid grid-cols-12 gap-1">
                {stats.heatmapWeeks.map((week, wi) => (
                  <div key={wi} className="grid grid-rows-7 gap-1">
                    {week.map((cell) => (
                      <div
                        key={cell.date}
                        title={`${cell.date}: ${cell.count} solved`}
                        className="w-full aspect-square rounded-[4px]"
                        style={{ backgroundColor: heatmapCellBg(cell.level) }}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </section>

            {/* Actions: Export + Reset */}
            <section className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <button
                type="button"
                onClick={onExportData}
                className="cc-btn cc-btn-secondary cc-btn-md"
              >
                <Download className="w-4 h-4" />
                <span>Export my data</span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="cc-btn cc-btn-danger-ghost cc-btn-md"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset progress</span>
              </button>
            </section>
          </div>
        </aside>
      </div>

      <ConfirmModal
        isOpen={confirmResetOpen}
        title="Reset all progress?"
        description="This will clear all solved problem records, XP, streaks, and unlocked solutions. Your profile name and custom problems will remain intact."
        confirmLabel={isResetting ? 'Resetting...' : 'Reset progress'}
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </>
  );
};
