import { Language } from '../types';

const TIMERS_STORAGE_KEY = 'codecase_timers_v1';
const TIMER_VISIBLE_KEY = 'codecase_timer_visible';

export interface ProblemTimerRecord {
  elapsedSeconds: number;
  bestSolveSeconds?: number;
  pausedByUser?: boolean;
  completed?: boolean;
  updatedAt: string;
}

export function formatDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(rem).padStart(2, '0');
  if (hrs > 0) {
    const hh = String(hrs).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function loadAllTimers(): Record<string, ProblemTimerRecord> {
  try {
    const raw = localStorage.getItem(TIMERS_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, ProblemTimerRecord>;
  } catch {
    return {};
  }
}

export function getProblemTimer(problemId: string): ProblemTimerRecord {
  const all = loadAllTimers();
  return (
    all[problemId] || {
      elapsedSeconds: 0,
      pausedByUser: false,
      completed: false,
      updatedAt: new Date().toISOString(),
    }
  );
}

export function saveProblemTimer(problemId: string, record: ProblemTimerRecord): void {
  try {
    const all = loadAllTimers();
    all[problemId] = {
      ...record,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(TIMERS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota errors
  }
}

export function clearAllTimers(): void {
  try {
    localStorage.removeItem(TIMERS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function getTimerVisible(): boolean {
  try {
    const raw = localStorage.getItem(TIMER_VISIBLE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setTimerVisible(visible: boolean): void {
  try {
    localStorage.setItem(TIMER_VISIBLE_KEY, String(visible));
  } catch {
    // ignore
  }
}

export function getLocalDraft(problemId: string, language: Language): string | null {
  try {
    return localStorage.getItem(`codecase_draft_${problemId}_${language}`);
  } catch {
    return null;
  }
}

export function saveLocalDraft(problemId: string, language: Language, code: string): void {
  try {
    localStorage.setItem(`codecase_draft_${problemId}_${language}`, code);
  } catch {
    // ignore
  }
}

const NOTES_STORAGE_KEY = 'codecase_notes_v1';

export function loadAllLocalNotes(): Record<string, string> {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getLocalNote(problemId: string): string {
  const all = loadAllLocalNotes();
  return typeof all[problemId] === 'string' ? all[problemId] : '';
}

export function saveLocalNote(problemId: string, content: string): void {
  try {
    const all = loadAllLocalNotes();
    if (!content.trim()) {
      delete all[problemId];
    } else {
      all[problemId] = content;
    }
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}
