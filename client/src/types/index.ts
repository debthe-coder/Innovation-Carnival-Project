export type Language = 'python' | 'java' | 'cpp' | 'c';
export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export type NavTab = 'add' | 'practice' | 'library' | 'my-problems';
export type ThemeMode = 'dark' | 'light';

export interface ProblemExample {
  input: string;
  output: string;
  explanation?: string;
}

export interface PublicTestCase {
  id: string;
  testNumber: number;
  isHidden: boolean;
  input?: string;
  expectedOutput?: string;
  category?: string;
}

export interface PublicProblem {
  id: string;
  title: string;
  originalStatement?: string;
  normalizedStatement: string;
  explanation: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string[];
  examples: ProblemExample[];
  starterCodeByLanguage: Record<Language, string>;
  referenceSolutionExplanation?: string;
  testCases: PublicTestCase[];
  difficulty: Difficulty;
  topics: string[];
  isCustom: boolean;
  generatedFromTitle?: boolean;
  hasReferenceSolution: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExecutionResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  executionTimeMs: number;
  memoryKb?: number;
  timedOut: boolean;
  compilationError?: string;
  runtimeError?: string;
  line?: number;
}

export interface TestCaseEvaluation {
  testId: string;
  testNumber: number;
  passed: boolean;
  isHidden: boolean;
  category?: string;
  failureCategory?: string;
  executionTimeMs: number;
  memoryKb?: number;
  diagnostic?: string;
  line?: number;
  input?: string;
  expectedOutput?: string;
  actualOutput?: string;
}

export interface TestSuiteResult {
  totalTests: number;
  passedTests: number;
  allPassed: boolean;
  language: Language;
  codeHash: string;
  unlockToken?: string;
  results: TestCaseEvaluation[];
  summary: string;
}

export interface UserProgress {
  problemId: string;
  solved: boolean;
  lastLanguage: string;
  bestPassed: number;
  totalTests: number;
  lastAttemptAt: string;
  solvedAt?: string;
  bestTimeSeconds?: number;
  lastSolveSeconds?: number;
}

export interface SolveEvent {
  problemId: string;
  title: string;
  difficulty: Difficulty;
  topics: string[];
  language: Language;
  solvedAt: string;
  isDailyChallenge?: boolean;
  solveTimeSeconds?: number;
}

export interface ExplainErrorResponse {
  explanation: string;
  nudge: string;
  source: 'ai' | 'diagnostic';
}

export interface UserProfile {
  displayName: string;
  usernameOrEmail: string;
  avatarDataUrl: string | null;
  memberSince: string;
  dailyGoal: number;
  solveHistory: SolveEvent[];
  bookmarks: string[];
}
