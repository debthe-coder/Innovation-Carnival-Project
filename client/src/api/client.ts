import {
  ExecutionResult,
  ExplainErrorResponse,
  Language,
  PublicProblem,
  TestSuiteResult,
  UserProfile,
  UserProgress,
} from '../types';

const API_BASE = '/api';

export const apiClient = {
  async getHealth() {
    const res = await fetch(`${API_BASE}/health`);
    return res.json();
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
    const res = await fetch(`${API_BASE}/problems?${params.toString()}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to fetch problems');
    return data;
  },

  async getProblem(id: string): Promise<PublicProblem> {
    const res = await fetch(`${API_BASE}/problems/${id}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to fetch problem');
    return data.problem;
  },

  async analyzeProblem(
    rawText: string,
    customTitle?: string,
    geminiApiKey?: string
  ): Promise<PublicProblem> {
    const res = await fetch(`${API_BASE}/problems/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawText, customTitle, geminiApiKey }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to analyze problem');
    return data.problem;
  },

  async saveProblem(problem: PublicProblem): Promise<PublicProblem> {
    const res = await fetch(`${API_BASE}/problems`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(problem),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save problem');
    return data.problem;
  },

  async deleteProblem(id: string): Promise<void> {
    const res = await fetch(`${API_BASE}/problems/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete problem');
  },

  async exportCustomProblems() {
    const res = await fetch(`${API_BASE}/problems/export/custom`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to export problems');
    return data;
  },

  async importCustomProblems(payload: unknown) {
    const res = await fetch(`${API_BASE}/problems/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to import problems');
    return data;
  },

  async runCustomCode(
    language: Language,
    code: string,
    customInput: string
  ): Promise<ExecutionResult> {
    const res = await fetch(`${API_BASE}/execute/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language, code, customInput }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Execution failed');
    return data.result;
  },

  async runTestSuite(
    problemId: string,
    language: Language,
    code: string
  ): Promise<TestSuiteResult> {
    const res = await fetch(`${API_BASE}/execute/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problemId, language, code }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Test suite failed');
    return data.data;
  },

  async checkUnlockStatus(
    problemId: string,
    language: Language,
    code: string,
    unlockToken?: string
  ): Promise<{ unlocked: boolean; codeHash: string }> {
    const res = await fetch(`${API_BASE}/solutions/unlock-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problemId, language, code, unlockToken }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unlock check failed');
    return data;
  },

  async revealSolution(
    problemId: string,
    language: Language,
    code: string,
    unlockToken?: string
  ): Promise<{ unlocked: boolean; language: Language; solutionCode: string; explanation: string }> {
    const res = await fetch(`${API_BASE}/solutions/reveal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problemId, language, code, unlockToken }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reveal solution');
    return data;
  },

  async getDraft(problemId: string, language: Language): Promise<string | null> {
    const res = await fetch(`${API_BASE}/drafts/${problemId}/${language}`);
    const data = await res.json();
    return data.code ?? null;
  },

  async saveDraft(problemId: string, language: Language, code: string): Promise<void> {
    await fetch(`${API_BASE}/drafts/${problemId}/${language}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
  },

  async getNote(problemId: string): Promise<string> {
    try {
      const res = await fetch(`${API_BASE}/notes/${problemId}`);
      const data = await res.json();
      return typeof data.content === 'string' ? data.content : '';
    } catch {
      return '';
    }
  },

  async getAllNotes(): Promise<Record<string, string>> {
    try {
      const res = await fetch(`${API_BASE}/notes`);
      const data = await res.json();
      return data.notes && typeof data.notes === 'object' ? data.notes : {};
    } catch {
      return {};
    }
  },

  async saveNote(problemId: string, content: string): Promise<void> {
    try {
      await fetch(`${API_BASE}/notes/${problemId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
    } catch {
      // fallback to localStorage handled by caller
    }
  },

  async getAllProgress(): Promise<Record<string, UserProgress>> {
    const res = await fetch(`${API_BASE}/progress`);
    const data = await res.json();
    return data.progress ?? {};
  },

  async resetProgress(): Promise<void> {
    const res = await fetch(`${API_BASE}/progress/reset`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reset progress');
  },

  async saveSolveTime(problemId: string, solveSeconds: number): Promise<UserProgress | null> {
    try {
      const res = await fetch(`${API_BASE}/progress/solve-time`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problemId, solveSeconds }),
      });
      const data = await res.json();
      return data.progress ?? null;
    } catch {
      return null;
    }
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
    const res = await fetch(`${API_BASE}/execute/explain-error`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to analyze error');
    return {
      explanation: data.explanation,
      nudge: data.nudge,
      source: data.source || 'diagnostic',
    };
  },

  async getProfile(): Promise<UserProfile | null> {
    try {
      const res = await fetch(`${API_BASE}/profile`);
      const data = await res.json();
      return data.profile ?? null;
    } catch {
      return null;
    }
  },

  async saveProfile(profile: UserProfile): Promise<void> {
    try {
      await fetch(`${API_BASE}/profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
    } catch {
      // Fallback to localStorage handled by caller
    }
  },
};
