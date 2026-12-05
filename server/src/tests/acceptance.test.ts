import { Database } from '../db/database.js';
import { AIProblemParser } from '../services/aiParser.js';
import { CodeExecutor } from '../services/executor.js';
import { TestRunnerService } from '../services/testRunner.js';
import { SolutionVault } from '../services/solutionVault.js';
import { seedDatabase } from '../db/seed.js';

async function runAcceptanceTests() {
  console.log('=== STARTING CODE&CASE ACCEPTANCE TESTS ===\n');

  console.log('[Test 1] Verifying Problem Library Seed...');
  seedDatabase();
  const totalCount = Database.getProblemCount();
  console.log(`Problem count: ${totalCount}`);
  if (totalCount < 100) {
    throw new Error(`Expected at least 100 problems, got ${totalCount}`);
  }
  console.log('✓ PASS: Problem library contains 100+ problems.\n');

  console.log('[Test 2] Testing Code Execution in Python, C, C++, and Java...');
  const pyResult = await CodeExecutor.execute(
    'python',
    'import sys; print(f"Hello {sys.stdin.read().strip()}")',
    'Antigravity'
  );
  if (pyResult.stdout.trim() !== 'Hello Antigravity') {
    throw new Error(`Python execution failed: ${pyResult.stderr}`);
  }
  console.log('✓ PASS: Python code execution.');

  const cCode = `#include <stdio.h>\nint main() { char name[50]; if (scanf("%49s", name)) printf("Hello %s\\n", name); return 0; }`;
  const cResult = await CodeExecutor.execute('c', cCode, 'Antigravity');
  if (cResult.stdout.trim() !== 'Hello Antigravity') {
    throw new Error(`C execution failed: ${cResult.stderr}`);
  }
  console.log('✓ PASS: C code execution.');

  const cppCode = `#include <iostream>\n#include <string>\nusing namespace std;\nint main() { string s; if (cin >> s) cout << "Hello " << s << endl; return 0; }`;
  const cppResult = await CodeExecutor.execute('cpp', cppCode, 'Antigravity');
  if (cppResult.stdout.trim() !== 'Hello Antigravity') {
    throw new Error(`C++ execution failed: ${cppResult.stderr}`);
  }
  console.log('✓ PASS: C++ code execution.');

  const javaCode = `import java.util.Scanner;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (sc.hasNext()) System.out.println("Hello " + sc.next());\n    }\n}`;
  const javaResult = await CodeExecutor.execute('java', javaCode, 'Antigravity');
  if (javaResult.stdout.trim() !== 'Hello Antigravity') {
    throw new Error(`Java execution failed: ${javaResult.stderr}`);
  }
  console.log('✓ PASS: Java code execution.\n');

  console.log('[Test 3] Testing Title-Only & Full-Statement Add Your Own Problem...');
  const titleOnly = await AIProblemParser.analyzeProblem({ customTitle: 'prime number' });
  if (!titleOnly.generatedFromTitle) {
    throw new Error('Expected generatedFromTitle=true for title-only submission');
  }
  Database.saveProblem(titleOnly);
  const hiddenCount = titleOnly.testCases.filter((t) => t.isHidden).length;
  const sampleCount = titleOnly.testCases.filter((t) => !t.isHidden).length;
  if (sampleCount < 2 || hiddenCount < 6) {
    throw new Error(`Expected >=2 sample and >=6 hidden tests, got ${sampleCount} sample, ${hiddenCount} hidden`);
  }
  const primeSuite = await TestRunnerService.runFullTestSuite(
    titleOnly.id,
    'python',
    titleOnly.referenceSolutionsByLanguage.python
  );
  if (!primeSuite.allPassed) {
    throw new Error('Title-only generated reference solution did not pass its generated tests!');
  }
  console.log('✓ PASS: Title-only generation produces verified samples + hidden tests.\n');

  const userRawProblem = `
Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.
You may assume that each input would have exactly one solution, and you may not use the same element twice.
Input: 4 elements, 2 7 11 15, target 9
Output: 0 1
  `;
  const analyzed = await AIProblemParser.analyzeProblem({
    rawText: userRawProblem,
    customTitle: 'Custom Two Sum',
  });
  Database.saveProblem(analyzed);
  console.log('✓ PASS: Custom problem analyzed and persisted.\n');

  console.log('[Test 4] Running test suite for Custom Problem with correct vs incorrect code...');
  const correctPyCode = analyzed.referenceSolutionsByLanguage.python;
  const fullSuiteResult = await TestRunnerService.runFullTestSuite(analyzed.id, 'python', correctPyCode);
  if (!fullSuiteResult.allPassed || !fullSuiteResult.unlockToken) {
    throw new Error('Expected all tests to pass and unlockToken returned');
  }
  console.log('✓ PASS: 100% test pass produces valid unlockToken.\n');

  console.log('[Test 5] Testing Solution Vault Security & Lock enforcement...');
  const correctHash = SolutionVault.computeCodeHash(correctPyCode);
  if (!SolutionVault.verifyUnlockToken(fullSuiteResult.unlockToken, analyzed.id, 'python', correctHash)) {
    throw new Error('Expected token to be valid for exact code');
  }
  const tamperedHash = SolutionVault.computeCodeHash(correctPyCode + '\n# small edit');
  if (SolutionVault.verifyUnlockToken(fullSuiteResult.unlockToken, analyzed.id, 'python', tamperedHash)) {
    throw new Error('Security flaw: Tampered code was unlocked without re-running tests!');
  }
  console.log('✓ PASS: Solution locking vault strictly invalidates unlock if code is modified.\n');

  console.log('[Test 6] Running incorrect code to verify failure diagnostics...');
  const wrongSuite = await TestRunnerService.runFullTestSuite(analyzed.id, 'python', 'print("0 0")');
  if (wrongSuite.allPassed || wrongSuite.unlockToken) {
    throw new Error('Wrong code should fail and NOT receive an unlock token');
  }
  console.log('✓ PASS: Incorrect code fails and does NOT unlock solution.\n');

  console.log('=== ALL ACCEPTANCE TESTS PASSED SUCCESSFULLY! ===');
}

runAcceptanceTests().catch((err) => {
  console.error('Acceptance test failed:', err);
  process.exit(1);
});
