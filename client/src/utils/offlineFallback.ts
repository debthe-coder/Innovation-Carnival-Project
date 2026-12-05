import staticProblemsRaw from '../data/staticProblems.json';
import {
  ExecutionResult,
  ExplainErrorResponse,
  Language,
  PublicProblem,
  TestCaseEvaluation,
  TestSuiteResult,
  UserProgress,
} from '../types';
import { getLocalDraft, loadAllLocalNotes, saveLocalDraft } from './timerStorage';

interface FullTestCase {
  id: string;
  input: string;
  expectedOutput: string;
  isHidden: boolean;
  category?: string;
}

interface FullProblemRecord extends Omit<PublicProblem, 'testCases' | 'hasReferenceSolution'> {
  referenceSolutionsByLanguage: Record<Language, string>;
  referenceSolutionExplanation: string;
  testCases: FullTestCase[];
}

const CUSTOM_PROBLEMS_KEY = 'codecase_custom_problems_v1';
const STATIC_PROGRESS_KEY = 'codecase_static_progress_v1';

const staticLibrary: FullProblemRecord[] = staticProblemsRaw as unknown as FullProblemRecord[];

function loadCustomProblems(): FullProblemRecord[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PROBLEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCustomProblems(list: FullProblemRecord[]): void {
  try {
    localStorage.setItem(CUSTOM_PROBLEMS_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

function toPublicProblem(p: FullProblemRecord): PublicProblem {
  return {
    id: p.id,
    title: p.title,
    originalStatement: p.originalStatement,
    normalizedStatement: p.normalizedStatement,
    explanation: p.explanation,
    inputFormat: p.inputFormat,
    outputFormat: p.outputFormat,
    constraints: p.constraints || [],
    examples: p.examples || [],
    difficulty: p.difficulty,
    topics: p.topics || ['General'],
    starterCodeByLanguage: p.starterCodeByLanguage,
    testCases: (p.testCases || []).map((tc, idx) => ({
      id: tc.id,
      testNumber: idx + 1,
      input: tc.isHidden ? '' : tc.input,
      expectedOutput: tc.isHidden ? '' : tc.expectedOutput,
      isHidden: tc.isHidden,
      category: tc.category,
    })),
    isCustom: Boolean(p.isCustom),
    generatedFromTitle: Boolean(p.generatedFromTitle),
    hasReferenceSolution: true,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function findFullProblem(id: string): FullProblemRecord | undefined {
  return (
    loadCustomProblems().find((p) => p.id === id) ||
    staticLibrary.find((p) => p.id === id)
  );
}

function loadStaticProgressMap(): Record<string, UserProgress> {
  try {
    const raw = localStorage.getItem(STATIC_PROGRESS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStaticProgressMap(map: Record<string, UserProgress>): void {
  try {
    localStorage.setItem(STATIC_PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function hashString(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function makeUnlockToken(problemId: string, language: Language, code: string): string {
  return `static:${problemId}:${language}:${hashString(code)}`;
}

// ============================================================
// Lazy Pyodide Loader for Browser-Side Python Execution
// ============================================================
let pyodidePromise: Promise<any> | null = null;

async function getPyodide(): Promise<any> {
  if ((window as any).__ccPyodide) {
    return (window as any).__ccPyodide;
  }
  if (!pyodidePromise) {
    pyodidePromise = new Promise((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-cc-pyodide]');
      const initRuntime = async () => {
        try {
          const loadPyodide = (window as any).loadPyodide;
          if (!loadPyodide) {
            throw new Error('Pyodide failed to initialize.');
          }
          const py = await loadPyodide({
            indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/',
          });
          (window as any).__ccPyodide = py;
          resolve(py);
        } catch (err) {
          pyodidePromise = null;
          reject(err);
        }
      };

      if (existing && (window as any).loadPyodide) {
        initRuntime();
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js';
      script.async = true;
      script.setAttribute('data-cc-pyodide', 'true');
      script.onload = initRuntime;
      script.onerror = () => {
        pyodidePromise = null;
        reject(
          new Error(
            'Could not load Python WebAssembly runtime (Pyodide). Check your network or connect a Code&Case backend server in Settings.'
          )
        );
      };
      document.head.appendChild(script);
    });
  }
  return pyodidePromise;
}

async function runPythonInBrowser(code: string, stdinText: string): Promise<ExecutionResult> {
  const start = performance.now();
  try {
    const py = await getPyodide();
    py.globals.set('__cc_code', code);
    py.globals.set('__cc_stdin', stdinText || '');

    const rawResult = await py.runPythonAsync(`
import sys, io, traceback

_old_stdin, _old_stdout, _old_stderr = sys.stdin, sys.stdout, sys.stderr
sys.stdin = io.StringIO(__cc_stdin)
_out_buf = io.StringIO()
_err_buf = io.StringIO()
sys.stdout = _out_buf
sys.stderr = _err_buf

_exit_code = 0
_comp_err = ""
_run_err = ""
_err_line = None

try:
    _compiled = compile(__cc_code, "<solution>", "exec")
    _ns = {"__name__": "__main__"}
    exec(_compiled, _ns)
except SyntaxError as e:
    _exit_code = 1
    _err_line = e.lineno
    _comp_err = f"SyntaxError on line {e.lineno}: {e.msg}\\n  {(e.text or '').strip()}"
except SystemExit as e:
    _exit_code = int(e.code) if isinstance(e.code, int) else 0
except Exception as e:
    _exit_code = 1
    _tb = traceback.extract_tb(e.__traceback__)
    for _frame in reversed(_tb):
        if _frame.filename == "<solution>":
            _err_line = _frame.lineno
            break
    _run_err = traceback.format_exc()
finally:
    sys.stdin = _old_stdin
    sys.stdout = _old_stdout
    sys.stderr = _old_stderr

import json as _json
_json.dumps({
    "stdout": _out_buf.getvalue(),
    "stderr": _err_buf.getvalue(),
    "exitCode": _exit_code,
    "compilationError": _comp_err,
    "runtimeError": _run_err,
    "line": _err_line,
})
`);
    const parsed = JSON.parse(String(rawResult));
    const elapsed = Math.max(1, Math.round(performance.now() - start));
    return {
      stdout: parsed.stdout || '',
      stderr: parsed.stderr || '',
      exitCode: parsed.exitCode ?? 0,
      executionTimeMs: elapsed,
      timedOut: false,
      compilationError: parsed.compilationError || undefined,
      runtimeError: parsed.runtimeError || undefined,
      line: parsed.line || undefined,
    };
  } catch (err: any) {
    return {
      stdout: '',
      stderr: err?.message || 'Python runtime failed in browser.',
      exitCode: 1,
      executionTimeMs: Math.round(performance.now() - start),
      timedOut: false,
      runtimeError: err?.message || 'Python runtime failed in browser.',
    };
  }
}

function normalizeOutput(s: string): string {
  return (s || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

// ============================================================
// Client-Side Quick/Detailed Problem Analyzer
// ============================================================
function createFallbackCustomProblem(
  rawText: string,
  customTitle?: string
): FullProblemRecord {
  const titleSeed =
    (customTitle || '').trim() ||
    rawText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)[0]
      ?.slice(0, 48) ||
    'Custom Coding Challenge';

  const normalized = titleSeed.toLowerCase();
  const isTitleOnly = !rawText.trim();
  const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();

  // Built-in instant templates for classic topics
  if (normalized.includes('prime')) {
    return {
      id,
      title: customTitle?.trim() || 'Check Prime Number',
      originalStatement: rawText,
      normalizedStatement:
        'Given an integer `n`, determine whether `n` is a prime number. Print `YES` if it is prime, otherwise print `NO`.',
      explanation:
        'A prime number is greater than 1 and has no positive divisors other than 1 and itself. Check divisors from 2 up to sqrt(n).',
      inputFormat: 'A single integer `n`.',
      outputFormat: 'Print `YES` if `n` is prime, otherwise `NO`.',
      constraints: ['0 <= n <= 10^9'],
      examples: [
        { input: '7', output: 'YES', explanation: '7 is only divisible by 1 and 7.' },
        { input: '12', output: 'NO', explanation: '12 is divisible by 2, 3, 4, and 6.' },
      ],
      difficulty: 'Easy',
      topics: ['Math', 'Loops'],
      starterCodeByLanguage: {
        python: 'import sys\n\ndef solve():\n    n = int(sys.stdin.read().strip())\n    # Write your solution here\n    print("YES")\n\nif __name__ == "__main__":\n    solve()\n',
        java: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        long n = sc.nextLong();\n        System.out.println("YES");\n    }\n}\n',
        cpp: '#include <iostream>\nusing namespace std;\nint main() {\n    long long n;\n    cin >> n;\n    cout << "YES\\n";\n    return 0;\n}\n',
        c: '#include <stdio.h>\nint main() {\n    long long n;\n    scanf("%lld", &n);\n    printf("YES\\n");\n    return 0;\n}\n',
      },
      referenceSolutionsByLanguage: {
        python:
          'import sys\n\ndef solve():\n    n = int(sys.stdin.read().strip())\n    if n < 2:\n        print("NO")\n        return\n    i = 2\n    while i * i <= n:\n        if n % i == 0:\n            print("NO")\n            return\n        i += 1\n    print("YES")\n\nif __name__ == "__main__":\n    solve()\n',
        java:
          'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        long n = sc.nextLong();\n        if (n < 2) { System.out.println("NO"); return; }\n        for (long i = 2; i * i <= n; i++) {\n            if (n % i == 0) { System.out.println("NO"); return; }\n        }\n        System.out.println("YES");\n    }\n}\n',
        cpp:
          '#include <iostream>\nusing namespace std;\nint main() {\n    long long n;\n    cin >> n;\n    if (n < 2) { cout << "NO\\n"; return 0; }\n    for (long long i = 2; i * i <= n; i++) {\n        if (n % i == 0) { cout << "NO\\n"; return 0; }\n    }\n    cout << "YES\\n";\n    return 0;\n}\n',
        c:
          '#include <stdio.h>\nint main() {\n    long long n;\n    scanf("%lld", &n);\n    if (n < 2) { printf("NO\\n"); return 0; }\n    for (long long i = 2; i * i <= n; i++) {\n        if (n % i == 0) { printf("NO\\n"); return 0; }\n    }\n    printf("YES\\n");\n    return 0;\n}\n',
      },
      referenceSolutionExplanation:
        'Test divisibility from 2 up to floor(sqrt(n)). Any factor larger than sqrt(n) pairs with a smaller factor.',
      testCases: [
        { id: 'tc-1', input: '7', expectedOutput: 'YES', isHidden: false, category: 'sample' },
        { id: 'tc-2', input: '12', expectedOutput: 'NO', isHidden: false, category: 'sample' },
        { id: 'tc-3', input: '1', expectedOutput: 'NO', isHidden: true, category: 'edge' },
        { id: 'tc-4', input: '2', expectedOutput: 'YES', isHidden: true, category: 'edge' },
        { id: 'tc-5', input: '97', expectedOutput: 'YES', isHidden: true, category: 'normal' },
        { id: 'tc-6', input: '100', expectedOutput: 'NO', isHidden: true, category: 'normal' },
      ],
      isCustom: true,
      generatedFromTitle: isTitleOnly,
      createdAt: now,
      updatedAt: now,
    };
  }

  // Generic structured extraction fallback
  return {
    id,
    title: titleSeed,
    originalStatement: rawText,
    normalizedStatement:
      rawText.trim() ||
      `Solve the coding challenge "${titleSeed}". Read input from standard input and print the required output to standard output.`,
    explanation: `Break "${titleSeed}" into parsing standard input, computing the core logic step by step, and printing the exact formatted result.`,
    inputFormat: 'Read problem inputs from standard input (STDIN).',
    outputFormat: 'Print the computed answer to standard output (STDOUT).',
    constraints: ['Standard execution limits apply (edit problem to refine test cases).'],
    examples: [{ input: '5', output: '5', explanation: 'Sample placeholder case (click Edit to customize).' }],
    difficulty: 'Medium',
    topics: ['Custom', 'Problem Solving'],
    starterCodeByLanguage: {
      python: 'import sys\n\ndef solve():\n    data = sys.stdin.read().strip()\n    print(data)\n\nif __name__ == "__main__":\n    solve()\n',
      java: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (sc.hasNextLine()) System.out.println(sc.nextLine());\n    }\n}\n',
      cpp: '#include <iostream>\n#include <string>\nusing namespace std;\nint main() {\n    string s;\n    if (getline(cin, s)) cout << s << "\\n";\n    return 0;\n}\n',
      c: '#include <stdio.h>\nint main() {\n    char buf[1024];\n    if (fgets(buf, sizeof(buf), stdin)) printf("%s", buf);\n    return 0;\n}\n',
    },
    referenceSolutionsByLanguage: {
      python: 'import sys\n\ndef solve():\n    print(sys.stdin.read().strip())\n\nif __name__ == "__main__":\n    solve()\n',
      java: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (sc.hasNextLine()) System.out.println(sc.nextLine());\n    }\n}\n',
      cpp: '#include <iostream>\n#include <string>\nusing namespace std;\nint main() {\n    string s;\n    if (getline(cin, s)) cout << s << "\\n";\n    return 0;\n}\n',
      c: '#include <stdio.h>\nint main() {\n    char buf[1024];\n    if (fgets(buf, sizeof(buf), stdin)) printf("%s", buf);\n    return 0;\n}\n',
    },
    referenceSolutionExplanation:
      'Generated in browser offline mode. Connect a Code&Case backend server (or Gemini API key) for full automated test synthesis.',
    testCases: [
      { id: 'tc-1', input: '5', expectedOutput: '5', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: '42', expectedOutput: '42', isHidden: true, category: 'normal' },
    ],
    isCustom: true,
    generatedFromTitle: isTitleOnly,
    createdAt: now,
    updatedAt: now,
  };
}

// ============================================================
// Public Offline Fallback API
// ============================================================
export const offlineFallback = {
  listProblems(filter?: {
    search?: string;
    difficulty?: string;
    topic?: string;
    isCustom?: boolean;
  }): { success: boolean; count: number; problems: PublicProblem[] } {
    const custom = loadCustomProblems();
    let list: FullProblemRecord[] = [];
    if (filter?.isCustom === true) {
      list = custom;
    } else if (filter?.isCustom === false) {
      list = staticLibrary;
    } else {
      list = [...custom, ...staticLibrary];
    }

    if (filter?.difficulty && filter.difficulty !== 'All') {
      list = list.filter((p) => p.difficulty === filter.difficulty);
    }
    if (filter?.topic && filter.topic !== 'All') {
      list = list.filter((p) => (p.topics || []).includes(filter.topic!));
    }
    if (filter?.search?.trim()) {
      const q = filter.search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.normalizedStatement.toLowerCase().includes(q) ||
          (p.topics || []).some((t) => t.toLowerCase().includes(q))
      );
    }

    return {
      success: true,
      count: list.length,
      problems: list.map(toPublicProblem),
    };
  },

  getProblem(id: string): PublicProblem {
    const found = findFullProblem(id);
    if (!found) {
      throw new Error(`Problem "${id}" not found`);
    }
    return toPublicProblem(found);
  },

  async analyzeProblem(
    rawText: string,
    customTitle?: string,
    geminiApiKey?: string
  ): Promise<PublicProblem> {
    let generated: FullProblemRecord | null = null;

    if (geminiApiKey?.trim()) {
      try {
        const prompt = `Convert this coding problem into strict JSON with keys: title, difficulty ("Easy"|"Medium"|"Hard"), topics (string[]), normalizedStatement, explanation, inputFormat, outputFormat, constraints (string[]), examples ({input,output,explanation}[]), testCases ({input,expectedOutput,isHidden}[]), pyStarter, pySolution, solutionExplanation.
Title hint: ${customTitle || '(none)'}
Statement: ${rawText || '(generate from title)'}`;

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
            geminiApiKey.trim()
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: 'application/json' },
            }),
          }
        );
        if (res.ok) {
          const payload = await res.json();
          const rawJson = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (rawJson) {
            const parsed = JSON.parse(rawJson);
            const fallback = createFallbackCustomProblem(rawText, customTitle || parsed.title);
            generated = {
              ...fallback,
              title: parsed.title || fallback.title,
              difficulty: ['Easy', 'Medium', 'Hard'].includes(parsed.difficulty)
                ? parsed.difficulty
                : fallback.difficulty,
              topics: Array.isArray(parsed.topics) && parsed.topics.length ? parsed.topics : fallback.topics,
              normalizedStatement: parsed.normalizedStatement || fallback.normalizedStatement,
              explanation: parsed.explanation || fallback.explanation,
              inputFormat: parsed.inputFormat || fallback.inputFormat,
              outputFormat: parsed.outputFormat || fallback.outputFormat,
              constraints: Array.isArray(parsed.constraints) ? parsed.constraints : fallback.constraints,
              examples: Array.isArray(parsed.examples) && parsed.examples.length ? parsed.examples : fallback.examples,
              starterCodeByLanguage: {
                ...fallback.starterCodeByLanguage,
                python: parsed.pyStarter || fallback.starterCodeByLanguage.python,
              },
              referenceSolutionsByLanguage: {
                ...fallback.referenceSolutionsByLanguage,
                python: parsed.pySolution || fallback.referenceSolutionsByLanguage.python,
              },
              referenceSolutionExplanation:
                parsed.solutionExplanation || fallback.referenceSolutionExplanation,
              testCases:
                Array.isArray(parsed.testCases) && parsed.testCases.length
                  ? parsed.testCases.map((tc: any, i: number) => ({
                      id: `tc-${i + 1}`,
                      input: String(tc.input ?? ''),
                      expectedOutput: String(tc.expectedOutput ?? ''),
                      isHidden: Boolean(tc.isHidden),
                      category: tc.isHidden ? 'normal' : 'sample',
                    }))
                  : fallback.testCases,
            };
          }
        }
      } catch {
        // Fallback to deterministic generator below
      }
    }

    if (!generated) {
      generated = createFallbackCustomProblem(rawText, customTitle);
    }

    const existing = loadCustomProblems();
    saveCustomProblems([generated, ...existing]);
    return toPublicProblem(generated);
  },

  saveProblem(problem: PublicProblem): PublicProblem {
    const custom = loadCustomProblems();
    const idx = custom.findIndex((p) => p.id === problem.id);
    if (idx >= 0) {
      const merged: FullProblemRecord = {
        ...custom[idx],
        ...problem,
        testCases: custom[idx].testCases,
        updatedAt: new Date().toISOString(),
      };
      custom[idx] = merged;
      saveCustomProblems(custom);
      return toPublicProblem(merged);
    }

    const staticMatch = staticLibrary.find((p) => p.id === problem.id);
    const clonedBase = staticMatch || createFallbackCustomProblem('', problem.title);
    const cloned: FullProblemRecord = {
      ...clonedBase,
      ...problem,
      testCases: clonedBase.testCases,
      isCustom: true,
      updatedAt: new Date().toISOString(),
    };
    saveCustomProblems([cloned, ...custom]);
    return toPublicProblem(cloned);
  },

  deleteProblem(id: string): void {
    const custom = loadCustomProblems().filter((p) => p.id !== id);
    saveCustomProblems(custom);
  },

  exportCustomProblems() {
    return {
      exportedAt: new Date().toISOString(),
      app: 'Code&Case',
      problems: loadCustomProblems(),
      notes: loadAllLocalNotes(),
    };
  },

  importCustomProblems(payload: any): { success: boolean; importedCount: number } {
    const incoming: FullProblemRecord[] = Array.isArray(payload?.problems)
      ? payload.problems
      : [];
    const current = loadCustomProblems();
    const byId = new Map(current.map((p) => [p.id, p]));
    let importedCount = 0;
    for (const p of incoming) {
      if (p?.id && p?.title) {
        byId.set(p.id, { ...p, isCustom: true });
        importedCount++;
      }
    }
    saveCustomProblems(Array.from(byId.values()));
    return { success: true, importedCount };
  },

  async runCustomCode(
    language: Language,
    code: string,
    customInput: string
  ): Promise<ExecutionResult> {
    if (language === 'python') {
      return runPythonInBrowser(code, customInput);
    }
    return {
      stdout: '',
      stderr: `${language.toUpperCase()} compilation is unavailable on static hosting without a connected backend server.`,
      exitCode: 1,
      executionTimeMs: 0,
      timedOut: false,
      compilationError: `Browser-only static mode runs Python 3 directly in WebAssembly.\nTo compile and run ${language.toUpperCase()}, run Code&Case locally ("npm start") or add a deployed Backend Server URL in Settings.`,
    };
  },

  async runTestSuite(
    problemId: string,
    language: Language,
    code: string
  ): Promise<TestSuiteResult> {
    const prob = findFullProblem(problemId);
    if (!prob) {
      throw new Error('Problem not found');
    }

    const codeHash = hashString(code);
    if (language !== 'python') {
      return {
        allPassed: false,
        passedTests: 0,
        totalTests: prob.testCases.length,
        language,
        codeHash,
        results: [
          {
            testId: 'static-lang-notice',
            testNumber: 1,
            isHidden: false,
            passed: false,
            executionTimeMs: 0,
            failureCategory: 'Backend Server Required',
            diagnostic: `${language.toUpperCase()} execution requires a connected Code&Case backend server (set Backend URL in Settings, or switch LANG to Python 3 to run right in your browser).`,
          },
        ],
        summary: `Switch to Python 3 for in-browser execution or connect a backend server for ${language.toUpperCase()}.`,
      };
    }

    const evaluations: TestCaseEvaluation[] = [];
    let passedCount = 0;

    for (let i = 0; i < prob.testCases.length; i++) {
      const tc = prob.testCases[i];
      const execRes = await runPythonInBrowser(code, tc.input);
      const actual = normalizeOutput(execRes.stdout);
      const expected = normalizeOutput(tc.expectedOutput);
      const hasErr = Boolean(execRes.compilationError || execRes.runtimeError || execRes.exitCode !== 0);
      const passed = !hasErr && actual === expected;

      if (passed) passedCount++;

      evaluations.push({
        testId: tc.id,
        testNumber: i + 1,
        isHidden: tc.isHidden,
        passed,
        executionTimeMs: execRes.executionTimeMs,
        input: tc.isHidden ? undefined : tc.input,
        expectedOutput: tc.isHidden ? undefined : tc.expectedOutput,
        actualOutput: tc.isHidden ? undefined : execRes.stdout.trimEnd(),
        failureCategory: passed
          ? undefined
          : execRes.compilationError
            ? 'Syntax Error'
            : execRes.runtimeError
              ? 'Runtime Error'
              : 'Wrong Answer',
        diagnostic: passed
          ? undefined
          : execRes.compilationError ||
            execRes.runtimeError ||
            (tc.isHidden
              ? 'Output did not match expected result on hidden test case.'
              : `Expected "${expected}", got "${actual || '(no output)'}".`),
        line: execRes.line,
      });
    }

    const allPassed = passedCount === prob.testCases.length && prob.testCases.length > 0;
    const unlockToken = allPassed ? makeUnlockToken(problemId, language, code) : undefined;

    if (allPassed) {
      const map = loadStaticProgressMap();
      const prev = map[problemId];
      map[problemId] = {
        problemId,
        solved: true,
        lastLanguage: language,
        bestPassed: passedCount,
        totalTests: prob.testCases.length,
        lastAttemptAt: new Date().toISOString(),
        solvedAt: prev?.solvedAt || new Date().toISOString(),
        bestTimeSeconds: prev?.bestTimeSeconds,
        lastSolveSeconds: prev?.lastSolveSeconds,
      };
      saveStaticProgressMap(map);
    }

    return {
      allPassed,
      passedTests: passedCount,
      totalTests: prob.testCases.length,
      language,
      codeHash,
      results: evaluations,
      unlockToken,
      summary: allPassed
        ? `All ${prob.testCases.length} tests passed!`
        : `${passedCount}/${prob.testCases.length} tests passed`,
    };
  },

  checkUnlockStatus(
    problemId: string,
    language: Language,
    code: string,
    unlockToken?: string
  ): { unlocked: boolean; codeHash: string } {
    const expected = makeUnlockToken(problemId, language, code);
    return {
      unlocked: Boolean(unlockToken && unlockToken === expected),
      codeHash: hashString(code),
    };
  },

  revealSolution(
    problemId: string,
    language: Language,
    code: string,
    unlockToken?: string
  ): { unlocked: boolean; language: Language; solutionCode: string; explanation: string } {
    const expected = makeUnlockToken(problemId, language, code);
    if (!unlockToken || unlockToken !== expected) {
      throw new Error('Pass all tests first to unlock the reference solution.');
    }
    const prob = findFullProblem(problemId);
    if (!prob) throw new Error('Problem not found');
    return {
      unlocked: true,
      language,
      solutionCode:
        prob.referenceSolutionsByLanguage?.[language] || '// Reference solution unavailable.',
      explanation: prob.referenceSolutionExplanation || '',
    };
  },

  getDraft(problemId: string, language: Language): string | null {
    return getLocalDraft(problemId, language);
  },

  saveDraft(problemId: string, language: Language, code: string): void {
    saveLocalDraft(problemId, language, code);
  },

  getAllProgress(): Record<string, UserProgress> {
    return loadStaticProgressMap();
  },

  resetProgress(): void {
    saveStaticProgressMap({});
  },

  saveSolveTime(problemId: string, solveSeconds: number): UserProgress | null {
    const map = loadStaticProgressMap();
    const cur = map[problemId];
    if (!cur) return null;
    const prevBest = cur.bestTimeSeconds;
    const nextBest =
      typeof prevBest === 'number' && prevBest > 0
        ? Math.min(prevBest, solveSeconds)
        : solveSeconds;
    const updated: UserProgress = {
      ...cur,
      bestTimeSeconds: nextBest,
      lastSolveSeconds: solveSeconds,
    };
    map[problemId] = updated;
    saveStaticProgressMap(map);
    return updated;
  },

  explainError(payload: {
    failureCategory?: string;
    errorMessage?: string;
    line?: number;
    expectedOutput?: string;
    actualOutput?: string;
  }): ExplainErrorResponse {
    const msg = payload.errorMessage || '';
    let explanation = 'Your output differs slightly from the expected result or triggered an error.';
    let nudge = 'Print intermediate values on Sample test inputs to trace what changed.';

    if (/SyntaxError/i.test(msg)) {
      explanation = `There is a syntax issue${payload.line ? ` near line ${payload.line}` : ''} preventing Python from parsing your code.`;
      nudge = 'Check colons `:`, matching parentheses/quotes, and consistent 4-space indentation.';
    } else if (/ZeroDivisionError/i.test(msg)) {
      explanation = 'Your code divided by zero on one of the boundary inputs.';
      nudge = 'Guard divisors with `if d != 0:` before dividing.';
    } else if (/IndexError|ValueError|EOFError/i.test(msg)) {
      explanation = 'Input parsing or list indexing went out of bounds.';
      nudge = 'Verify how many tokens are on each line of STDIN and guard empty inputs cleanly.';
    } else if (
      payload.expectedOutput !== undefined &&
      payload.actualOutput !== undefined &&
      normalizeOutput(payload.expectedOutput).toLowerCase() ===
        normalizeOutput(payload.actualOutput).toLowerCase()
    ) {
      explanation = 'Your answer has the right characters, but letter casing (UPPER vs lower) differs.';
      nudge = 'Check exact output capitalization specified in Output Format.';
    }

    return {
      explanation,
      nudge,
      source: 'diagnostic',
    };
  },
};
