import {
  ExecutionResult,
  ExplainErrorResponse,
  Language,
  PublicProblem,
  TestSuiteResult,
  UserProfile,
  UserProgress,
} from '../types';
import { offlineFallback } from '../utils/offlineFallback';

class BackendUnavailableError extends Error {}
class ApiHttpError extends Error {}

let backendReachableCache: boolean | null = null;

export function resetApiConnectionCache(): void {
  backendReachableCache = null;
}

function getApiBase(): string {
  const custom =
    typeof localStorage !== 'undefined'
      ? localStorage.getItem('codecase_backend_url')?.trim()
      : '';
  if (custom) {
    return `${custom.replace(/\/+$/, '')}/api`;
  }
  const envUrl = (import.meta as any).env?.VITE_API_URL?.trim();
  if (envUrl) {
    return `${envUrl.replace(/\/+$/, '')}/api`;
  }
  return '/api';
}

async function requestJson(path: string, init?: RequestInit): Promise<any> {
  if (backendReachableCache === false) {
    throw new BackendUnavailableError('Static offline mode active');
  }
  const res = await fetch(`${getApiBase()}${path}`, init);
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    backendReachableCache = false;
    throw new BackendUnavailableError('Non-JSON response from origin');
  }
  backendReachableCache = true;
  const data = await res.json();
  if (!res.ok) {
    throw new ApiHttpError(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function withFallback<T>(
  networkFn: () => Promise<T>,
  fallbackFn: () => T | Promise<T>
): Promise<T> {
  try {
    return await networkFn();
  } catch (err) {
    if (err instanceof ApiHttpError) {
      throw err;
    }
    backendReachableCache = false;
    return await fallbackFn();
  }
}

export const apiClient = {
  async getHealth() {
    return withFallback(
      () => requestJson('/health'),
      () => ({ status: 'static', mode: 'browser', problemsCount: 106 })
    );
  },

  async listProblems(filter?: {
    search?: string;
    difficulty?: string;
    topic?: string;
    isCustom?: boolean;
  }): Promise<{ success: boolean; count: number; problems: PublicProblem[] }> {
    const params = new URLSearchParams();
    if (filter?.search) params.append('search', filter.search);
    if (filter?.difficulty) params.append('difficulty', filter.difficulty);
    if (filter?.topic) params.append('topic', filter.topic);
    if (filter?.isCustom !== undefined) params.append('isCustom', String(filter.isCustom));

    return withFallback(
      () => requestJson(`/problems?${params.toString()}`),
      () => offlineFallback.listProblems(filter)
    );
  },

  async getProblem(id: string): Promise<PublicProblem> {
    return withFallback(
      async () => {
        const data = await requestJson(`/problems/${id}`);
        return data.problem;
      },
      () => offlineFallback.getProblem(id)
    );
  },

  async analyzeProblem(
    rawText: string,
    customTitle?: string,
    geminiApiKey?: string
  ): Promise<PublicProblem> {
    return withFallback(
      async () => {
        const data = await requestJson('/problems/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rawText, customTitle, geminiApiKey }),
        });
        return data.problem;
      },
      () => offlineFallback.analyzeProblem(rawText, customTitle, geminiApiKey)
    );
  },

  async saveProblem(problem: PublicProblem): Promise<PublicProblem> {
    return withFallback(
      async () => {
        const data = await requestJson('/problems', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(problem),
        });
        return data.problem;
      },
      () => offlineFallback.saveProblem(problem)
    );
  },

  async deleteProblem(id: string): Promise<void> {
    await withFallback(
      () => requestJson(`/problems/${id}`, { method: 'DELETE' }),
      () => {
        offlineFallback.deleteProblem(id);
      }
    );
  },

  async exportCustomProblems() {
    return withFallback(
      () => requestJson('/problems/export/custom'),
      () => offlineFallback.exportCustomProblems()
    );
  },

  async importCustomProblems(payload: unknown) {
    return withFallback(
      () =>
        requestJson('/problems/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
      () => offlineFallback.importCustomProblems(payload)
    );
  },

  async runCustomCode(
    language: Language,
    code: string,
    customInput: string
  ): Promise<ExecutionResult> {
    return withFallback(
      async () => {
        const data = await requestJson('/execute/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ language, code, customInput }),
        });
        return data.result;
      },
      () => offlineFallback.runCustomCode(language, code, customInput)
    );
  },

  async runTestSuite(
    problemId: string,
    language: Language,
    code: string
  ): Promise<TestSuiteResult> {
    return withFallback(
      async () => {
        const data = await requestJson('/execute/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ problemId, language, code }),
        });
        return data.data;
      },
      () => offlineFallback.runTestSuite(problemId, language, code)
    );
  },

  async checkUnlockStatus(
    problemId: string,
    language: Language,
    code: string,
    unlockToken?: string
  ): Promise<{ unlocked: boolean; codeHash: string }> {
    return withFallback(
      () =>
        requestJson('/solutions/unlock-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ problemId, language, code, unlockToken }),
        }),
      () => offlineFallback.checkUnlockStatus(problemId, language, code, unlockToken)
    );
  },

  async revealSolution(
    problemId: string,
    language: Language,
    code: string,
    unlockToken?: string
  ): Promise<{ unlocked: boolean; language: Language; solutionCode: string; explanation: string }> {
    return withFallback(
      () =>
        requestJson('/solutions/reveal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ problemId, language, code, unlockToken }),
        }),
      () => offlineFallback.revealSolution(problemId, language, code, unlockToken)
    );
  },

  async getDraft(problemId: string, language: Language): Promise<string | null> {
    return withFallback(
      async () => {
        const data = await requestJson(`/drafts/${problemId}/${language}`);
        return data.code ?? null;
      },
      () => offlineFallback.getDraft(problemId, language)
    );
  },

  async saveDraft(problemId: string, language: Language, code: string): Promise<void> {
    await withFallback(
      () =>
        requestJson(`/drafts/${problemId}/${language}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        }),
      () => {
        offlineFallback.saveDraft(problemId, language, code);
      }
    );
  },

  async getNote(problemId: string): Promise<string> {
    try {
      const data = await requestJson(`/notes/${problemId}`);
      return typeof data.content === 'string' ? data.content : '';
    } catch {
      return '';
    }
  },

  async getAllNotes(): Promise<Record<string, string>> {
    try {
      const data = await requestJson('/notes');
      return data.notes && typeof data.notes === 'object' ? data.notes : {};
    } catch {
      return {};
    }
  },

  async saveNote(problemId: string, content: string): Promise<void> {
    try {
      await requestJson(`/notes/${problemId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
    } catch {
      // fallback to localStorage handled by caller
    }
  },

  async getAllProgress(): Promise<Record<string, UserProgress>> {
    return withFallback(
      async () => {
        const data = await requestJson('/progress');
        return data.progress ?? {};
      },
      () => offlineFallback.getAllProgress()
    );
  },

  async resetProgress(): Promise<void> {
    await withFallback(
      () => requestJson('/progress/reset', { method: 'POST' }),
      () => {
        offlineFallback.resetProgress();
      }
    );
  },

  async saveSolveTime(problemId: string, solveSeconds: number): Promise<UserProgress | null> {
    return withFallback(
      async () => {
        const data = await requestJson('/progress/solve-time', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ problemId, solveSeconds }),
        });
        return data.progress ?? null;
      },
      () => offlineFallback.saveSolveTime(problemId, solveSeconds)
    );
  },

  async explainError(payload: {
    problemId?: string;
    language: Language;
    code: string;
    failureCategory?: string;
    errorMessage?: string;
    line?: number;
    isHidden?: boolean;
    input?: string;
    expectedOutput?: string;
    actualOutput?: string;
    geminiApiKey?: string;
  }): Promise<ExplainErrorResponse> {
    return withFallback(
      async () => {
        const data = await requestJson('/execute/explain-error', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        return {
          explanation: data.explanation,
          nudge: data.nudge,
          source: data.source || 'diagnostic',
        };
      },
      () => offlineFallback.explainError(payload)
    );
  },

  async getProfile(): Promise<UserProfile | null> {
    try {
      const data = await requestJson('/profile');
      return data.profile ?? null;
    } catch {
      return null;
    }
  },

  async saveProfile(profile: UserProfile): Promise<void> {
    try {
      await requestJson('/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
    } catch {
      // Fallback to localStorage handled by caller
    }
  },
};
