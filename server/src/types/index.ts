export type Language = 'python' | 'java' | 'cpp' | 'c';
export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export interface ProblemExample {
  input: string;
  output: string;
  explanation?: string;
}

export interface TestCase {
  id: string;
  input: string;
  expectedOutput: string;
  isHidden: boolean;
  category?: string;
}

export interface PublicTestCase {
  id: string;
  testNumber: number;
  isHidden: boolean;
  input?: string;
  expectedOutput?: string;
  category?: string;
}

export interface Problem {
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
  referenceSolutionsByLanguage: Record<Language, string>;
  referenceSolutionExplanation?: string;
  testCases: TestCase[];
  difficulty: Difficulty;
  topics: string[];
  isCustom: boolean;
  generatedFromTitle?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicProblem extends Omit<Problem, 'referenceSolutionsByLanguage' | 'testCases'> {
  testCases: PublicTestCase[];
  hasReferenceSolution: boolean;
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
