import { CodeExecutor } from './executor.js';
import { Database } from '../db/database.js';
import { SolutionVault } from './solutionVault.js';
import { ExecutionResult, Language, TestCaseEvaluation, TestSuiteResult } from '../types/index.js';

export class TestRunnerService {
  static async runSingleExecution(
    language: Language,
    code: string,
    customInput: string
  ): Promise<ExecutionResult> {
    return CodeExecutor.execute(language, code, customInput);
  }

  static async runFullTestSuite(
    problemId: string,
    language: Language,
    code: string
  ): Promise<TestSuiteResult> {
    const problem = Database.getRawProblem(problemId);
    if (!problem) {
      throw new Error(`Problem with ID ${problemId} not found.`);
    }

    const codeHash = SolutionVault.computeCodeHash(code);
    const testCases = problem.testCases || [];
    const evaluations: TestCaseEvaluation[] = [];
    let passedCount = 0;
    let compilationFailed = false;
    let compilationErrorMsg = '';
    let compilationLine: number | undefined = undefined;

    for (let i = 0; i < testCases.length; i++) {
      const tc = testCases[i];
      const testNumber = i + 1;

      if (compilationFailed) {
        evaluations.push({
          testId: tc.id,
          testNumber,
          passed: false,
          isHidden: tc.isHidden,
          category: tc.category,
          failureCategory: 'Compilation Error',
          executionTimeMs: 0,
          diagnostic: compilationErrorMsg,
          line: compilationLine,
          input: tc.isHidden ? undefined : tc.input,
          expectedOutput: tc.isHidden ? undefined : tc.expectedOutput,
        });
        continue;
      }

      const execResult = await CodeExecutor.execute(language, code, tc.input);

      if (execResult.compilationError) {
        compilationFailed = true;
        compilationErrorMsg = execResult.compilationError;
        compilationLine = execResult.line;
        evaluations.push({
          testId: tc.id,
          testNumber,
          passed: false,
          isHidden: tc.isHidden,
          category: tc.category,
          failureCategory: 'Compilation Error',
          executionTimeMs: execResult.executionTimeMs,
          diagnostic: execResult.compilationError,
          line: execResult.line,
          input: tc.isHidden ? undefined : tc.input,
          expectedOutput: tc.isHidden ? undefined : tc.expectedOutput,
        });
        continue;
      }

      if (execResult.timedOut) {
        evaluations.push({
          testId: tc.id,
          testNumber,
          passed: false,
          isHidden: tc.isHidden,
          category: tc.category,
          failureCategory: 'Time Limit Exceeded',
          executionTimeMs: execResult.executionTimeMs,
          memoryKb: execResult.memoryKb,
          diagnostic: 'Execution timed out. Check for infinite loops or non-terminating recursion.',
          input: tc.isHidden ? undefined : tc.input,
          expectedOutput: tc.isHidden ? undefined : tc.expectedOutput,
        });
        continue;
      }

      if (execResult.exitCode !== 0 || execResult.runtimeError) {
        evaluations.push({
          testId: tc.id,
          testNumber,
          passed: false,
          isHidden: tc.isHidden,
          category: tc.category,
          failureCategory: 'Runtime Error',
          executionTimeMs: execResult.executionTimeMs,
          memoryKb: execResult.memoryKb,
          diagnostic: execResult.runtimeError || execResult.stderr,
          line: execResult.line,
          actualOutput: tc.isHidden ? undefined : execResult.stdout,
          input: tc.isHidden ? undefined : tc.input,
          expectedOutput: tc.isHidden ? undefined : tc.expectedOutput,
        });
        continue;
      }

      const actualNorm = CodeExecutor.normalizeOutput(execResult.stdout);
      const expectedNorm = CodeExecutor.normalizeOutput(tc.expectedOutput);
      const passed = actualNorm === expectedNorm;

      if (passed) {
        passedCount++;
        evaluations.push({
          testId: tc.id,
          testNumber,
          passed: true,
          isHidden: tc.isHidden,
          category: tc.category,
          executionTimeMs: execResult.executionTimeMs,
          memoryKb: execResult.memoryKb,
          actualOutput: tc.isHidden ? undefined : actualNorm,
          expectedOutput: tc.isHidden ? undefined : expectedNorm,
          input: tc.isHidden ? undefined : tc.input,
        });
      } else {
        evaluations.push({
          testId: tc.id,
          testNumber,
          passed: false,
          isHidden: tc.isHidden,
          category: tc.category,
          failureCategory: 'Wrong Answer',
          executionTimeMs: execResult.executionTimeMs,
          memoryKb: execResult.memoryKb,
          actualOutput: tc.isHidden ? undefined : actualNorm,
          expectedOutput: tc.isHidden ? undefined : expectedNorm,
          input: tc.isHidden ? undefined : tc.input,
          diagnostic: tc.isHidden
            ? 'The program output did not match the expected result for this hidden validation test case.'
            : `Expected: "${expectedNorm}"\nActual: "${actualNorm}"`,
        });
      }
    }

    const allPassed = passedCount === testCases.length && testCases.length > 0;
    let unlockToken: string | undefined = undefined;

    if (allPassed) {
      unlockToken = SolutionVault.generateUnlockToken(problemId, language, codeHash);
      Database.recordUnlock(problemId, language, codeHash);
      Database.saveProgress(problemId, language, passedCount, testCases.length, true);
    } else {
      Database.saveProgress(problemId, language, passedCount, testCases.length, false);
    }

    return {
      totalTests: testCases.length,
      passedTests: passedCount,
      allPassed,
      language,
      codeHash,
      unlockToken,
      results: evaluations,
      summary: `${passedCount}/${testCases.length} TESTS PASSED`,
    };
  }
}
