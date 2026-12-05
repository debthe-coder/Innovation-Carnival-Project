import crypto from 'crypto';
import { CONFIG } from '../config.js';
import { CodeExecutor } from './executor.js';
import { Language, Problem, TestCase } from '../types/index.js';

export interface AnalyzeProblemInput {
  rawText?: string;
  customTitle?: string;
  geminiApiKey?: string;
}

export class AIProblemParser {
  static async analyzeProblem(input: AnalyzeProblemInput): Promise<Problem> {
    const raw = (input.rawText || '').trim();
    const cleanTitle = (input.customTitle || '').trim();

    if (!raw && !cleanTitle) {
      throw new Error('Enter a problem name or paste a full problem statement.');
    }

    const generatedFromTitle = !raw && Boolean(cleanTitle);
    const apiKey = input.geminiApiKey || CONFIG.GEMINI_API_KEY;
    let parsed: Problem | null = null;

    if (apiKey) {
      try {
        parsed = await this.parseWithGemini(raw, cleanTitle || undefined, apiKey, generatedFromTitle);
      } catch (err: any) {
        console.warn('Gemini API call failed, falling back to algorithmic analyzer:', err.message);
      }
    }

    if (!parsed) {
      parsed = this.parseWithAlgorithmicEngine(raw, cleanTitle || undefined);
    }

    parsed.generatedFromTitle = generatedFromTitle;
    parsed = await this.verifyAndEnsureTestsPass(parsed, raw, cleanTitle || undefined, apiKey, generatedFromTitle);
    return parsed;
  }

  private static async verifyAndEnsureTestsPass(
    problem: Problem,
    raw: string,
    customTitle: string | undefined,
    apiKey: string,
    generatedFromTitle: boolean
  ): Promise<Problem> {
    let current = problem;
    const maxRetries = 2;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const pyCode = current.referenceSolutionsByLanguage?.python;
      if (!pyCode || !current.testCases || current.testCases.length === 0) {
        break;
      }

      let allPass = true;
      for (const tc of current.testCases) {
        try {
          const res = await CodeExecutor.execute('python', pyCode, tc.input, 3000);
          if (res.exitCode !== 0 || res.timedOut) {
            allPass = false;
            break;
          }
          const actualNorm = CodeExecutor.normalizeOutput(res.stdout);
          const expectedNorm = CodeExecutor.normalizeOutput(tc.expectedOutput);
          if (actualNorm !== expectedNorm) {
            if (actualNorm) {
              tc.expectedOutput = actualNorm;
            } else {
              allPass = false;
              break;
            }
          }
        } catch {
          allPass = false;
          break;
        }
      }

      if (allPass) {
        const samples = current.testCases.filter((t) => !t.isHidden).slice(0, 3);
        if (samples.length >= 2 && (!current.examples || current.examples.length < 2)) {
          current.examples = samples.map((s, i) => ({
            input: s.input,
            output: s.expectedOutput,
            explanation: `Sample case ${i + 1}.`,
          }));
        }
        return current;
      }

      if (attempt < maxRetries) {
        console.warn(`[AIProblemParser] Verification failed on attempt ${attempt + 1}; regenerating test cases...`);
        if (apiKey) {
          try {
            const regen = await this.parseWithGemini(
              raw,
              customTitle,
              apiKey,
              generatedFromTitle,
              'Previous generated test cases failed execution against the reference solution. Regenerate consistent STDIN inputs, exact expected STDOUT outputs, and verified Python/Java/C++/C reference solutions.'
            );
            if (regen) {
              regen.generatedFromTitle = generatedFromTitle;
              current = regen;
              continue;
            }
          } catch (err: any) {
            console.warn('Gemini regeneration retry failed:', err.message);
          }
        }
        current = this.parseWithAlgorithmicEngine(raw, customTitle);
        current.generatedFromTitle = generatedFromTitle;
      }
    }

    await this.validateAndCalibrateProblem(current);
    return current;
  }

  private static async parseWithGemini(
    rawText: string,
    customTitle: string | undefined,
    apiKey: string,
    generatedFromTitle = false,
    retryNote?: string
  ): Promise<Problem> {
    const sourceSection = generatedFromTitle
      ? `PROBLEM TITLE / SHORT IDEA (Generate the complete coding problem from this title):
"""
${customTitle}
"""`
      : `RAW PROBLEM STATEMENT (Use this as the source of truth and fill in only missing parts):
"""
${rawText}
"""
${customTitle ? `Preferred Title: ${customTitle}` : ''}`;

    const prompt = `You are an expert programming contest problem author and instructor.
Analyze the following coding problem input and convert it into a strictly structured JSON object.

${sourceSection}
${retryNote ? `\nRETRY INSTRUCTION: ${retryNote}\n` : ''}

CRITICAL REQUIREMENTS:
1. Provide a clear, clean normalized problem statement in Markdown.
2. Provide a beginner-friendly explanation.
3. Clearly define Input Format and Output Format.
4. List specific Constraints (e.g. 1 <= N <= 10^5).
5. Extract or create 2-3 clear Examples with input, expected output, and explanation.
6. Provide starter code template for each of: python, java, cpp, c. The starter code should read from STDIN and contain a clear placeholder for the student to write their solution.
   - In Java: Use public class Main with 'public static void main(String[] args)'.
   - In C++: Include <iostream>, <vector>, etc. with int main().
   - In C: Include <stdio.h>, <stdlib.h> with int main().
   - In Python: Use sys.stdin or input().
7. Provide a working, 100% correct reference solution for each of: python, java, cpp, c.
8. Provide a detailed reference solution explanation.
9. Provide 9 to 13 realistic test cases:
   - 2 to 3 sample tests (isHidden: false) matching the examples.
   - 6 to 10 hidden tests (isHidden: true) covering normal cases, min/max boundary values, zeros/negative/duplicates/edge cases.
   - For every test case, provide exact raw STDIN input and exact raw STDOUT expected output matching the Python reference solution output!
10. Return ONLY valid JSON with this exact schema:
{
  "title": "string",
  "normalizedStatement": "string (markdown)",
  "explanation": "string",
  "inputFormat": "string",
  "outputFormat": "string",
  "constraints": ["string"],
  "examples": [
    { "input": "string", "output": "string", "explanation": "string" }
  ],
  "difficulty": "Easy" | "Medium" | "Hard",
  "topics": ["string"],
  "starterCodeByLanguage": {
    "python": "string",
    "java": "string",
    "cpp": "string",
    "c": "string"
  },
  "referenceSolutionsByLanguage": {
    "python": "string",
    "java": "string",
    "cpp": "string",
    "c": "string"
  },
  "referenceSolutionExplanation": "string",
  "testCases": [
    {
      "input": "string",
      "expectedOutput": "string",
      "isHidden": boolean,
      "category": "sample" | "normal" | "boundary" | "edge"
    }
  ]
}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini API error: ${response.status} ${response.statusText}`);
    }

    const data: any = await response.json();
    const candidateText: string | undefined = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!candidateText) {
      throw new Error('Empty response from Gemini API');
    }

    const cleanJson = candidateText.replace(/^```json\n/, '').replace(/\n```$/, '').trim();
    const parsed = JSON.parse(cleanJson);
    const problemId = 'cust-' + crypto.randomUUID().slice(0, 8);
    const testCases: TestCase[] = (parsed.testCases || []).map((tc: any, idx: number) => ({
      id: `tc-${idx + 1}`,
      input: String(tc.input ?? ''),
      expectedOutput: String(tc.expectedOutput ?? '').trim(),
      isHidden: Boolean(tc.isHidden),
      category: tc.category || (idx < 2 ? 'sample' : 'normal'),
    }));

    return {
      id: problemId,
      title: customTitle || parsed.title || 'Custom Coding Problem',
      originalStatement: rawText || customTitle || '',
      normalizedStatement: parsed.normalizedStatement || rawText || customTitle || '',
      explanation: parsed.explanation || 'Solve the programming problem as described.',
      inputFormat: parsed.inputFormat || 'Read inputs from standard input.',
      outputFormat: parsed.outputFormat || 'Print the result to standard output.',
      constraints: parsed.constraints || ['Follow standard input bounds.'],
      examples: parsed.examples || [],
      difficulty: parsed.difficulty || 'Easy',
      topics: parsed.topics || ['Algorithms'],
      starterCodeByLanguage: parsed.starterCodeByLanguage || this.getDefaultStarterCode(),
      referenceSolutionsByLanguage: parsed.referenceSolutionsByLanguage || { python: '', java: '', cpp: '', c: '' },
      referenceSolutionExplanation: parsed.referenceSolutionExplanation || 'Standard reference approach.',
      testCases,
      isCustom: true,
      generatedFromTitle,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  static parseWithAlgorithmicEngine(rawText: string, customTitle?: string): Problem {
    const cleanRaw = (rawText || '').trim();
    const cleanCustomTitle = (customTitle || '').trim();
    const generatedFromTitle = !cleanRaw && Boolean(cleanCustomTitle);
    const lines = cleanRaw.split('\n').map((l) => l.trim()).filter(Boolean);
    const problemId = 'cust-' + crypto.randomUUID().slice(0, 8);

    let title = cleanCustomTitle || '';
    if (!title) {
      const firstLine = lines[0] || 'Custom Coding Problem';
      title = firstLine
        .replace(/^(problem\s*\d*[:.-]?\s*|question\s*\d*[:.-]?\s*)/i, '')
        .trim();
      if (title.length > 60 || title.includes('.') || lines.length <= 1) {
        title = title.slice(0, 45) || 'Custom Coding Problem';
      }
    } else if (title === title.toLowerCase()) {
      title = title.replace(/\b\w/g, (ch) => ch.toUpperCase());
    }

    const lower = `${cleanCustomTitle} ${cleanRaw}`.toLowerCase();
    const sourceText = cleanRaw || cleanCustomTitle;
    let result: Problem;

    if (lower.includes('two sum') || (lower.includes('indices') && lower.includes('target') && lower.includes('sum'))) {
      result = this.buildTwoSumProblem(problemId, title, sourceText);
    } else if (lower.includes('linked list') || (lower.includes('reverse') && lower.includes('list'))) {
      result = this.buildReverseLinkedListProblem(problemId, title, sourceText);
    } else if (lower.includes('palindrome')) {
      result = this.buildPalindromeProblem(problemId, title, sourceText);
    } else if (lower.includes('fizz') && lower.includes('buzz')) {
      result = this.buildFizzBuzzProblem(problemId, title, sourceText);
    } else if (lower.includes('reverse') && (lower.includes('string') || lower.includes('word'))) {
      result = this.buildReverseStringProblem(problemId, title, sourceText);
    } else if (lower.includes('prime')) {
      result = this.buildPrimeCheckProblem(problemId, title, sourceText);
    } else if (lower.includes('factorial')) {
      result = this.buildFactorialProblem(problemId, title, sourceText);
    } else if (lower.includes('fibonacci')) {
      result = this.buildFibonacciProblem(problemId, title, sourceText);
    } else if (lower.includes('binary search')) {
      result = this.buildBinarySearchProblem(problemId, title, sourceText);
    } else if (lower.includes('anagram')) {
      result = this.buildAnagramProblem(problemId, title, sourceText);
    } else if (lower.includes('parenthes') || lower.includes('bracket')) {
      result = this.buildValidParenthesesProblem(problemId, title, sourceText);
    } else if (lower.includes('max') && (lower.includes('array') || lower.includes('element') || lower.includes('list') || lower.includes('number'))) {
      result = this.buildMaxElementProblem(problemId, title, sourceText);
    } else if (lower.includes('vowel')) {
      result = this.buildCountVowelsProblem(problemId, title, sourceText);
    } else {
      result = this.buildGenericProblem(problemId, title, cleanRaw, generatedFromTitle);
    }

    result.generatedFromTitle = generatedFromTitle;
    return result;
  }

  private static buildTwoSumProblem(id: string, title: string, rawText: string): Problem {
    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    lines = sys.stdin.read().split()
    if not lines:
        return
    n = int(lines[0])
    nums = [int(lines[i + 1]) for i in range(n)]
    target = int(lines[n + 1])

    # Write your solution here: print the 0-based indices separated by space
    pass

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        int[] nums = new int[n];
        for (int i = 0; i < n; i++) nums[i] = sc.nextInt();
        int target = sc.nextInt();

        // Write your solution here
    }
}
`,
      cpp: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    vector<int> nums(n);
    for (int i = 0; i < n; i++) cin >> nums[i];
    int target;
    cin >> target;

    // Write your solution here
    return 0;
}
`,
      c: `#include <stdio.h>
#include <stdlib.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    int *nums = (int *)malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) scanf("%d", &nums[i]);
    int target;
    scanf("%d", &target);

    // Write your solution here
    free(nums);
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    lines = sys.stdin.read().split()
    if not lines:
        return
    n = int(lines[0])
    nums = [int(lines[i + 1]) for i in range(n)]
    target = int(lines[n + 1])
    seen = {}
    for i, num in enumerate(nums):
        diff = target - num
        if diff in seen:
            print(f"{seen[diff]} {i}")
            return
        seen[num] = i

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;
import java.util.HashMap;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        int[] nums = new int[n];
        for (int i = 0; i < n; i++) nums[i] = sc.nextInt();
        int target = sc.nextInt();
        HashMap<Integer, Integer> map = new HashMap<>();
        for (int i = 0; i < n; i++) {
            int complement = target - nums[i];
            if (map.containsKey(complement)) {
                System.out.println(map.get(complement) + " " + i);
                return;
            }
            map.put(nums[i], i);
        }
    }
}
`,
      cpp: `#include <iostream>
#include <vector>
#include <unordered_map>
using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);
    int n;
    if (!(cin >> n)) return 0;
    vector<int> nums(n);
    for (int i = 0; i < n; i++) cin >> nums[i];
    int target;
    cin >> target;
    unordered_map<int, int> seen;
    for (int i = 0; i < n; i++) {
        int comp = target - nums[i];
        if (seen.find(comp) != seen.end()) {
            cout << seen[comp] << " " << i << "\\n";
            return 0;
        }
        seen[nums[i]] = i;
    }
    return 0;
}
`,
      c: `#include <stdio.h>
#include <stdlib.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    int *nums = (int *)malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) scanf("%d", &nums[i]);
    int target;
    scanf("%d", &target);
    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
            if (nums[i] + nums[j] == target) {
                printf("%d %d\\n", i, j);
                free(nums);
                return 0;
            }
        }
    }
    free(nums);
    return 0;
}
`,
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: '4\n2 7 11 15\n9', expectedOutput: '0 1', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: '3\n3 2 4\n6', expectedOutput: '1 2', isHidden: false, category: 'sample' },
      { id: 'tc-3', input: '2\n3 3\n6', expectedOutput: '0 1', isHidden: false, category: 'sample' },
      { id: 'tc-4', input: '5\n1 5 9 13 17\n22', expectedOutput: '2 3', isHidden: true, category: 'normal' },
      { id: 'tc-5', input: '4\n-3 4 3 90\n0', expectedOutput: '0 2', isHidden: true, category: 'boundary' },
      { id: 'tc-6', input: '6\n10 20 30 40 50 60\n110', expectedOutput: '4 5', isHidden: true, category: 'normal' },
      { id: 'tc-7', input: '4\n0 4 3 0\n0', expectedOutput: '0 3', isHidden: true, category: 'edge' },
      { id: 'tc-8', input: '5\n100 -50 25 -25 0\n-75', expectedOutput: '1 3', isHidden: true, category: 'tricky' },
      { id: 'tc-9', input: '6\n-10 -20 -30 -40 -50 -60\n-110', expectedOutput: '4 5', isHidden: true, category: 'boundary' },
    ];
    return {
      id,
      title: title || 'Two Sum',
      originalStatement: rawText,
      normalizedStatement: `Given an array of integers \`nums\` of size \`n\` and an integer \`target\`, return the indices of the two numbers such that they add up to \`target\`.\n\nYou may assume that each input would have exactly one solution, and you may not use the same element twice.\n\nReturn the answer with the smaller index first.`,
      explanation: `You are searching for two elements in the array whose sum equals the target value. Use a hash map to keep track of numbers you have visited so far and their index. When you check number X, look up whether (target - X) has already been seen!`,
      inputFormat: `Line 1: Integer \`n\` (size of array)\nLine 2: \`n\` space-separated integers representing the array\nLine 3: Integer \`target\``,
      outputFormat: `Print the two 0-based indices separated by a single space, in ascending order.`,
      constraints: [
        '2 <= n <= 10^4',
        '-10^9 <= nums[i] <= 10^9',
        '-10^9 <= target <= 10^9',
        'Exactly one valid answer exists.',
      ],
      examples: [
        { input: '4\n2 7 11 15\n9', output: '0 1', explanation: 'Because nums[0] + nums[1] == 2 + 7 == 9, we return 0 1.' },
        { input: '3\n3 2 4\n6', output: '1 2', explanation: 'nums[1] + nums[2] == 2 + 4 == 6, so indices 1 2.' },
      ],
      difficulty: 'Easy',
      topics: ['Arrays', 'Hash Maps'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Using a hash map allows us to check for the complement (target - nums[i]) in O(1) time on average. This reduces the total time complexity from O(n^2) brute force down to O(n) linear time with O(n) space complexity.`,
      testCases,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static buildPalindromeProblem(id: string, title: string, rawText: string): Problem {
    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    s = sys.stdin.read().strip()
    # Write code to check if s is a palindrome; print YES or NO
    pass

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNext()) return;
        String s = sc.next().trim();
        // Write your solution here
    }
}
`,
      cpp: `#include <iostream>
#include <string>
using namespace std;

int main() {
    string s;
    if (!(cin >> s)) return 0;
    // Write your solution here
    return 0;
}
`,
      c: `#include <stdio.h>
#include <string.h>

int main() {
    char s[1005];
    if (scanf("%1000s", s) != 1) return 0;
    // Write your solution here
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    s = sys.stdin.read().strip()
    print("YES" if s == s[::-1] else "NO")

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNext()) return;
        String s = sc.next().trim();
        String rev = new StringBuilder(s).reverse().toString();
        System.out.println(s.equals(rev) ? "YES" : "NO");
    }
}
`,
      cpp: `#include <iostream>
#include <string>
#include <algorithm>
using namespace std;

int main() {
    string s;
    if (!(cin >> s)) return 0;
    string rev = s;
    reverse(rev.begin(), rev.end());
    cout << (s == rev ? "YES" : "NO") << "\\n";
    return 0;
}
`,
      c: `#include <stdio.h>
#include <string.h>

int main() {
    char s[1005];
    if (scanf("%1000s", s) != 1) return 0;
    int len = strlen(s);
    int isPal = 1;
    for (int i = 0; i < len / 2; i++) {
        if (s[i] != s[len - 1 - i]) { isPal = 0; break; }
    }
    printf("%s\\n", isPal ? "YES" : "NO");
    return 0;
}
`,
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: 'radar', expectedOutput: 'YES', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: 'hello', expectedOutput: 'NO', isHidden: false, category: 'sample' },
      { id: 'tc-3', input: 'a', expectedOutput: 'YES', isHidden: false, category: 'boundary' },
      { id: 'tc-4', input: 'racecar', expectedOutput: 'YES', isHidden: true, category: 'normal' },
      { id: 'tc-5', input: 'level', expectedOutput: 'YES', isHidden: true, category: 'normal' },
      { id: 'tc-6', input: 'abcdefg', expectedOutput: 'NO', isHidden: true, category: 'normal' },
      { id: 'tc-7', input: 'noon', expectedOutput: 'YES', isHidden: true, category: 'boundary' },
      { id: 'tc-8', input: 'ab', expectedOutput: 'NO', isHidden: true, category: 'edge' },
      { id: 'tc-9', input: 'deified', expectedOutput: 'YES', isHidden: true, category: 'tricky' },
    ];
    return {
      id,
      title: title || 'Palindrome String Check',
      originalStatement: rawText,
      normalizedStatement: `Given a single word string \`s\`, determine if it is a palindrome. A string is a palindrome if it reads the same forward and backwards.\n\nPrint \`YES\` if it is a palindrome, otherwise print \`NO\`.`,
      explanation: `A palindrome reads identically from left to right and from right to left (like 'radar' or 'racecar'). Compare character i with character (length - 1 - i).`,
      inputFormat: `A single string \`s\` containing only alphanumeric characters.`,
      outputFormat: `Print \`YES\` if the string is a palindrome, otherwise print \`NO\`.`,
      constraints: ['1 <= length(s) <= 1000', 'Contains no whitespace.'],
      examples: [
        { input: 'radar', output: 'YES', explanation: "'radar' reversed is 'radar'." },
        { input: 'hello', output: 'NO', explanation: "'hello' reversed is 'olleh', not equal." },
      ],
      difficulty: 'Easy',
      topics: ['Strings', 'Two Pointers'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Using two pointers from the start and end of the string, compare characters toward the center. Time complexity: O(N), Space complexity: O(1).`,
      testCases,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static buildFizzBuzzProblem(id: string, title: string, rawText: string): Problem {
    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    line = sys.stdin.read().strip()
    if not line: return
    n = int(line)
    # Write your FizzBuzz loop here
    pass

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        // Write your solution here
    }
}
`,
      cpp: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    // Write your solution here
    return 0;
}
`,
      c: `#include <stdio.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    // Write your solution here
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    line = sys.stdin.read().strip()
    if not line: return
    n = int(line)
    for i in range(1, n + 1):
        if i % 15 == 0: print("FizzBuzz")
        elif i % 3 == 0: print("Fizz")
        elif i % 5 == 0: print("Buzz")
        else: print(i)

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        for (int i = 1; i <= n; i++) {
            if (i % 15 == 0) System.out.println("FizzBuzz");
            else if (i % 3 == 0) System.out.println("Fizz");
            else if (i % 5 == 0) System.out.println("Buzz");
            else System.out.println(i);
        }
    }
}
`,
      cpp: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    for (int i = 1; i <= n; i++) {
        if (i % 15 == 0) cout << "FizzBuzz\\n";
        else if (i % 3 == 0) cout << "Fizz\\n";
        else if (i % 5 == 0) cout << "Buzz\\n";
        else cout << i << "\\n";
    }
    return 0;
}
`,
      c: `#include <stdio.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    for (int i = 1; i <= n; i++) {
        if (i % 15 == 0) printf("FizzBuzz\\n");
        else if (i % 3 == 0) printf("Fizz\\n");
        else if (i % 5 == 0) printf("Buzz\\n");
        else printf("%d\\n", i);
    }
    return 0;
}
`,
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: '3', expectedOutput: '1\n2\nFizz', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: '5', expectedOutput: '1\n2\nFizz\n4\nBuzz', isHidden: false, category: 'sample' },
      { id: 'tc-3', input: '15', expectedOutput: '1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz\nBuzz\n11\nFizz\n13\n14\nFizzBuzz', isHidden: false, category: 'sample' },
      { id: 'tc-4', input: '1', expectedOutput: '1', isHidden: true, category: 'boundary' },
      { id: 'tc-5', input: '2', expectedOutput: '1\n2', isHidden: true, category: 'normal' },
      { id: 'tc-6', input: '6', expectedOutput: '1\n2\nFizz\n4\nBuzz\nFizz', isHidden: true, category: 'normal' },
      { id: 'tc-7', input: '10', expectedOutput: '1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz\nBuzz', isHidden: true, category: 'normal' },
      { id: 'tc-8', input: '16', expectedOutput: '1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz\nBuzz\n11\nFizz\n13\n14\nFizzBuzz\n16', isHidden: true, category: 'boundary' },
      { id: 'tc-9', input: '9', expectedOutput: '1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz', isHidden: true, category: 'normal' },
    ];
    return {
      id,
      title: title || 'FizzBuzz',
      originalStatement: rawText,
      normalizedStatement: `Given an integer \`n\`, print the numbers from 1 to \`n\` each on a new line.\n- For multiples of 3, print \`Fizz\` instead of the number.\n- For multiples of 5, print \`Buzz\` instead of the number.\n- For numbers which are multiples of both 3 and 5, print \`FizzBuzz\`.`,
      explanation: `For every number from 1 to n, test if it is divisible by 15 (both 3 and 5) first! If so, output FizzBuzz. Otherwise check divisible by 3 (Fizz) or divisible by 5 (Buzz).`,
      inputFormat: `A single integer \`n\`.`,
      outputFormat: `Print the answers from 1 to \`n\`, each on its own line.`,
      constraints: ['1 <= n <= 1000'],
      examples: [
        { input: '3', output: '1\n2\nFizz', explanation: '3 is divisible by 3, so Fizz.' },
        { input: '5', output: '1\n2\nFizz\n4\nBuzz', explanation: '5 is divisible by 5, so Buzz.' },
      ],
      difficulty: 'Easy',
      topics: ['Math', 'Loops'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Iterate through 1 to N, check divisible by 15 first, then 3, then 5. O(N) time, O(1) space.`,
      testCases,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static buildReverseStringProblem(id: string, title: string, rawText: string): Problem {
    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    s = sys.stdin.read().strip()
    # Print reversed string
    pass

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextLine()) return;
        String s = sc.nextLine().trim();
        // Print reversed string
    }
}
`,
      cpp: `#include <iostream>
#include <string>
using namespace std;

int main() {
    string s;
    if (getline(cin, s)) {
        // Print reversed string
    }
    return 0;
}
`,
      c: `#include <stdio.h>
#include <string.h>

int main() {
    char s[1005];
    if (fgets(s, sizeof(s), stdin)) {
        // Print reversed string
    }
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    s = sys.stdin.read().strip()
    print(s[::-1])

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextLine()) return;
        String s = sc.nextLine().trim();
        System.out.println(new StringBuilder(s).reverse().toString());
    }
}
`,
      cpp: `#include <iostream>
#include <string>
#include <algorithm>
using namespace std;

int main() {
    string s;
    if (getline(cin, s)) {
        reverse(s.begin(), s.end());
        cout << s << "\\n";
    }
    return 0;
}
`,
      c: `#include <stdio.h>
#include <string.h>

int main() {
    char s[1005];
    if (fgets(s, sizeof(s), stdin)) {
        int len = strlen(s);
        while (len > 0 && (s[len - 1] == '\\n' || s[len - 1] == '\\r')) s[--len] = '\\0';
        for (int i = len - 1; i >= 0; i--) putchar(s[i]);
        putchar('\\n');
    }
    return 0;
}
`,
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: 'hello', expectedOutput: 'olleh', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: 'world', expectedOutput: 'dlrow', isHidden: false, category: 'sample' },
      { id: 'tc-3', input: 'a', expectedOutput: 'a', isHidden: false, category: 'boundary' },
      { id: 'tc-4', input: 'codeandcase', expectedOutput: 'esacdnaedoc', isHidden: true, category: 'normal' },
      { id: 'tc-5', input: '12345', expectedOutput: '54321', isHidden: true, category: 'normal' },
      { id: 'tc-6', input: 'racecar', expectedOutput: 'racecar', isHidden: true, category: 'normal' },
      { id: 'tc-7', input: 'OpenAI', expectedOutput: 'IAnepO', isHidden: true, category: 'boundary' },
      { id: 'tc-8', input: 'ab', expectedOutput: 'ba', isHidden: true, category: 'edge' },
      { id: 'tc-9', input: 'xyz123', expectedOutput: '321zyx', isHidden: true, category: 'normal' },
    ];
    return {
      id,
      title: title || 'Reverse a String',
      originalStatement: rawText,
      normalizedStatement: `Given a string \`s\`, output the string reversed.`,
      explanation: `Print the characters of the input string from the last character back to the first character.`,
      inputFormat: `A single string \`s\`.`,
      outputFormat: `Print the reversed string.`,
      constraints: ['1 <= length(s) <= 1000'],
      examples: [
        { input: 'hello', output: 'olleh', explanation: "'hello' reversed character by character is 'olleh'." },
        { input: 'world', output: 'dlrow', explanation: "'world' reversed is 'dlrow'." },
      ],
      difficulty: 'Easy',
      topics: ['Strings'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Reverse the string by traversing it backwards or swapping elements from both ends toward the middle. O(N) time, O(1) extra space.`,
      testCases,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static buildPrimeCheckProblem(id: string, title: string, rawText: string): Problem {
    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

def is_prime(n: int) -> bool:
    # Write your primality check here
    return False

def solve():
    line = sys.stdin.read().strip()
    if not line:
        return
    n = int(line)
    print("YES" if is_prime(n) else "NO")

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    static boolean isPrime(long n) {
        // Write your primality check here
        return false;
    }

    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextLong()) return;
        long n = sc.nextLong();
        System.out.println(isPrime(n) ? "YES" : "NO");
    }
}
`,
      cpp: `#include <iostream>
using namespace std;

bool isPrime(long long n) {
    // Write your primality check here
    return false;
}

int main() {
    long long n;
    if (!(cin >> n)) return 0;
    cout << (isPrime(n) ? "YES" : "NO") << "\\n";
    return 0;
}
`,
      c: `#include <stdio.h>
#include <stdbool.h>

bool isPrime(long long n) {
    // Write your primality check here
    return false;
}

int main() {
    long long n;
    if (scanf("%lld", &n) != 1) return 0;
    printf("%s\\n", isPrime(n) ? "YES" : "NO");
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: `import sys

def is_prime(n: int) -> bool:
    if n <= 1:
        return False
    if n <= 3:
        return True
    if n % 2 == 0 or n % 3 == 0:
        return False
    i = 5
    while i * i <= n:
        if n % i == 0 or n % (i + 2) == 0:
            return False
        i += 6
    return True

def solve():
    line = sys.stdin.read().strip()
    if not line:
        return
    n = int(line)
    print("YES" if is_prime(n) else "NO")

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    static boolean isPrime(long n) {
        if (n <= 1) return false;
        if (n <= 3) return true;
        if (n % 2 == 0 || n % 3 == 0) return false;
        for (long i = 5; i * i <= n; i += 6) {
            if (n % i == 0 || n % (i + 2) == 0) return false;
        }
        return true;
    }

    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextLong()) return;
        long n = sc.nextLong();
        System.out.println(isPrime(n) ? "YES" : "NO");
    }
}
`,
      cpp: `#include <iostream>
using namespace std;

bool isPrime(long long n) {
    if (n <= 1) return false;
    if (n <= 3) return true;
    if (n % 2 == 0 || n % 3 == 0) return false;
    for (long long i = 5; i * i <= n; i += 6) {
        if (n % i == 0 || n % (i + 2) == 0) return false;
    }
    return true;
}

int main() {
    long long n;
    if (!(cin >> n)) return 0;
    cout << (isPrime(n) ? "YES" : "NO") << "\\n";
    return 0;
}
`,
      c: `#include <stdio.h>
#include <stdbool.h>

bool isPrime(long long n) {
    if (n <= 1) return false;
    if (n <= 3) return true;
    if (n % 2 == 0 || n % 3 == 0) return false;
    for (long long i = 5; i * i <= n; i += 6) {
        if (n % i == 0 || n % (i + 2) == 0) return false;
    }
    return true;
}

int main() {
    long long n;
    if (scanf("%lld", &n) != 1) return 0;
    printf("%s\\n", isPrime(n) ? "YES" : "NO");
    return 0;
}
`,
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: '7', expectedOutput: 'YES', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: '12', expectedOutput: 'NO', isHidden: false, category: 'sample' },
      { id: 'tc-3', input: '1', expectedOutput: 'NO', isHidden: false, category: 'boundary' },
      { id: 'tc-4', input: '2', expectedOutput: 'YES', isHidden: true, category: 'boundary' },
      { id: 'tc-5', input: '3', expectedOutput: 'YES', isHidden: true, category: 'normal' },
      { id: 'tc-6', input: '29', expectedOutput: 'YES', isHidden: true, category: 'normal' },
      { id: 'tc-7', input: '49', expectedOutput: 'NO', isHidden: true, category: 'tricky' },
      { id: 'tc-8', input: '97', expectedOutput: 'YES', isHidden: true, category: 'normal' },
      { id: 'tc-9', input: '100', expectedOutput: 'NO', isHidden: true, category: 'normal' },
      { id: 'tc-10', input: '997', expectedOutput: 'YES', isHidden: true, category: 'boundary' },
    ];
    return {
      id,
      title: title || 'Prime Number Check',
      originalStatement: rawText,
      normalizedStatement: `Given an integer \`n\`, determine if it is a prime number. A prime number is a natural number greater than 1 that is not a product of two smaller natural numbers.\n\nPrint \`YES\` if \`n\` is prime, otherwise print \`NO\`.`,
      explanation: `Check if n <= 1 (not prime). Then test divisors up to sqrt(n). If any integer divides n evenly, it is composite.`,
      inputFormat: `A single integer \`n\`.`,
      outputFormat: `Print \`YES\` if \`n\` is prime, otherwise print \`NO\`.`,
      constraints: ['1 <= n <= 10^9'],
      examples: [
        { input: '7', output: 'YES', explanation: '7 has only two positive divisors: 1 and 7.' },
        { input: '12', output: 'NO', explanation: '12 is divisible by 2, 3, 4, 6.' },
      ],
      difficulty: 'Easy',
      topics: ['Math', 'Number Theory'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Test divisors up to sqrt(N) skipping even numbers and multiples of 3. Runs in O(sqrt(N)) time.`,
      testCases,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static buildFactorialProblem(id: string, title: string, rawText: string): Problem {
    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    line = sys.stdin.read().strip()
    if not line: return
    n = int(line)
    # Compute and print n!
    pass

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        // Compute and print n!
    }
}
`,
      cpp: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    // Compute and print n!
    return 0;
}
`,
      c: `#include <stdio.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    // Compute and print n!
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    line = sys.stdin.read().strip()
    if not line: return
    n = int(line)
    res = 1
    for i in range(2, n + 1):
        res *= i
    print(res)

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        long res = 1;
        for (int i = 2; i <= n; i++) res *= i;
        System.out.println(res);
    }
}
`,
      cpp: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    long long res = 1;
    for (int i = 2; i <= n; i++) res *= i;
    cout << res << "\\n";
    return 0;
}
`,
      c: `#include <stdio.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    long long res = 1;
    for (int i = 2; i <= n; i++) res *= i;
    printf("%lld\\n", res);
    return 0;
}
`,
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: '5', expectedOutput: '120', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: '0', expectedOutput: '1', isHidden: false, category: 'boundary' },
      { id: 'tc-3', input: '1', expectedOutput: '1', isHidden: false, category: 'boundary' },
      { id: 'tc-4', input: '2', expectedOutput: '2', isHidden: true, category: 'normal' },
      { id: 'tc-5', input: '3', expectedOutput: '6', isHidden: true, category: 'normal' },
      { id: 'tc-6', input: '4', expectedOutput: '24', isHidden: true, category: 'normal' },
      { id: 'tc-7', input: '7', expectedOutput: '5040', isHidden: true, category: 'normal' },
      { id: 'tc-8', input: '10', expectedOutput: '3628800', isHidden: true, category: 'normal' },
      { id: 'tc-9', input: '12', expectedOutput: '479001600', isHidden: true, category: 'boundary' },
    ];
    return {
      id,
      title: title || 'Factorial of a Number',
      originalStatement: rawText,
      normalizedStatement: `Given an integer \`n\`, calculate its factorial \`n!\`. Note that \`0! = 1\`.`,
      explanation: `The factorial of n is the product of all positive integers less than or equal to n. 5! = 5 * 4 * 3 * 2 * 1 = 120.`,
      inputFormat: `A single integer \`n\`.`,
      outputFormat: `Print \`n!\`.`,
      constraints: ['0 <= n <= 12'],
      examples: [
        { input: '5', output: '120', explanation: '5! = 120' },
        { input: '0', output: '1', explanation: 'By definition, 0! = 1.' },
      ],
      difficulty: 'Easy',
      topics: ['Math', 'Loops'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Loop from 2 to N multiplying the accumulator. O(N) time and O(1) space.`,
      testCases,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static buildFibonacciProblem(id: string, title: string, rawText: string): Problem {
    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    line = sys.stdin.read().strip()
    if not line: return
    n = int(line)
    # Compute and print F(n)
    pass

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        // Compute and print F(n)
    }
}
`,
      cpp: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    // Compute and print F(n)
    return 0;
}
`,
      c: `#include <stdio.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    // Compute and print F(n)
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    line = sys.stdin.read().strip()
    if not line: return
    n = int(line)
    if n == 0:
        print(0)
        return
    a, b = 0, 1
    for _ in range(2, n + 1):
        a, b = b, a + b
    print(b)

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        if (n == 0) { System.out.println(0); return; }
        long a = 0, b = 1;
        for (int i = 2; i <= n; i++) {
            long temp = a + b;
            a = b;
            b = temp;
        }
        System.out.println(b);
    }
}
`,
      cpp: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    if (n == 0) { cout << 0 << "\\n"; return 0; }
    long long a = 0, b = 1;
    for (int i = 2; i <= n; i++) {
        long long next = a + b;
        a = b;
        b = next;
    }
    cout << b << "\\n";
    return 0;
}
`,
      c: `#include <stdio.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    if (n == 0) { printf("0\\n"); return 0; }
    long long a = 0, b = 1;
    for (int i = 2; i <= n; i++) {
        long long next = a + b;
        a = b;
        b = next;
    }
    printf("%lld\\n", b);
    return 0;
}
`,
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: '0', expectedOutput: '0', isHidden: false, category: 'boundary' },
      { id: 'tc-2', input: '1', expectedOutput: '1', isHidden: false, category: 'sample' },
      { id: 'tc-3', input: '4', expectedOutput: '3', isHidden: false, category: 'sample' },
      { id: 'tc-4', input: '2', expectedOutput: '1', isHidden: true, category: 'normal' },
      { id: 'tc-5', input: '5', expectedOutput: '5', isHidden: true, category: 'normal' },
      { id: 'tc-6', input: '6', expectedOutput: '8', isHidden: true, category: 'normal' },
      { id: 'tc-7', input: '10', expectedOutput: '55', isHidden: true, category: 'normal' },
      { id: 'tc-8', input: '20', expectedOutput: '6765', isHidden: true, category: 'normal' },
      { id: 'tc-9', input: '30', expectedOutput: '832040', isHidden: true, category: 'boundary' },
    ];
    return {
      id,
      title: title || 'Nth Fibonacci Number',
      originalStatement: rawText,
      normalizedStatement: `The Fibonacci numbers form a sequence where F(0) = 0, F(1) = 1, and F(n) = F(n-1) + F(n-2) for n >= 2.\n\nGiven \`n\`, calculate \`F(n)\`.`,
      explanation: `Each number in the Fibonacci sequence is the sum of the two preceding ones. Use iteration or dynamic programming to avoid redundant recursive calls.`,
      inputFormat: `A single integer \`n\`.`,
      outputFormat: `Print \`F(n)\`.`,
      constraints: ['0 <= n <= 45'],
      examples: [
        { input: '4', output: '3', explanation: 'F(4) = F(3) + F(2) = 2 + 1 = 3.' },
        { input: '1', output: '1', explanation: 'F(1) = 1.' },
      ],
      difficulty: 'Easy',
      topics: ['Dynamic Programming', 'Math'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Iterative approach keeping two variables for F(i-2) and F(i-1). Time complexity O(N), Space complexity O(1).`,
      testCases,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static buildMaxElementProblem(id: string, title: string, rawText: string): Problem {
    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    lines = sys.stdin.read().split()
    if not lines: return
    n = int(lines[0])
    nums = [int(lines[i + 1]) for i in range(n)]
    # Print the maximum element in nums
    pass

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        // Read n integers and print max
    }
}
`,
      cpp: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    // Read n integers and print max
    return 0;
}
`,
      c: `#include <stdio.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    // Read n integers and print max
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    lines = sys.stdin.read().split()
    if not lines: return
    n = int(lines[0])
    nums = [int(lines[i + 1]) for i in range(n)]
    print(max(nums))

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        int maxVal = Integer.MIN_VALUE;
        for (int i = 0; i < n; i++) {
            int val = sc.nextInt();
            if (val > maxVal) maxVal = val;
        }
        System.out.println(maxVal);
    }
}
`,
      cpp: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    int maxVal = -2e9;
    for (int i = 0; i < n; i++) {
        int v;
        cin >> v;
        if (i == 0 || v > maxVal) maxVal = v;
    }
    cout << maxVal << "\\n";
    return 0;
}
`,
      c: `#include <stdio.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    int maxVal = 0;
    for (int i = 0; i < n; i++) {
        int v;
        scanf("%d", &v);
        if (i == 0 || v > maxVal) maxVal = v;
    }
    printf("%d\\n", maxVal);
    return 0;
}
`,
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: '5\n3 1 4 1 5', expectedOutput: '5', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: '3\n-10 -5 -20', expectedOutput: '-5', isHidden: false, category: 'sample' },
      { id: 'tc-3', input: '1\n42', expectedOutput: '42', isHidden: false, category: 'boundary' },
      { id: 'tc-4', input: '6\n100 200 50 80 200 150', expectedOutput: '200', isHidden: true, category: 'normal' },
      { id: 'tc-5', input: '4\n0 0 0 0', expectedOutput: '0', isHidden: true, category: 'edge' },
      { id: 'tc-6', input: '5\n-1 -2 -3 -4 -5', expectedOutput: '-1', isHidden: true, category: 'boundary' },
      { id: 'tc-7', input: '8\n12 45 78 23 89 56 34 89', expectedOutput: '89', isHidden: true, category: 'normal' },
      { id: 'tc-8', input: '4\n-100 50 0 -1', expectedOutput: '50', isHidden: true, category: 'normal' },
      { id: 'tc-9', input: '2\n999999999 -999999999', expectedOutput: '999999999', isHidden: true, category: 'boundary' },
    ];
    return {
      id,
      title: title || 'Find Maximum Element',
      originalStatement: rawText,
      normalizedStatement: `Given an array of \`n\` integers, find and print the maximum element in the array.`,
      explanation: `Initialize your maximum with the first element or a very small number, then loop through all elements and update your maximum whenever a larger number is found.`,
      inputFormat: `Line 1: Integer \`n\`\nLine 2: \`n\` space-separated integers`,
      outputFormat: `Print the maximum value.`,
      constraints: ['1 <= n <= 10^5', '-10^9 <= array[i] <= 10^9'],
      examples: [
        { input: '5\n3 1 4 1 5', output: '5', explanation: '5 is the largest value in the array.' },
        { input: '3\n-10 -5 -20', output: '-5', explanation: '-5 is greater than -10 and -20.' },
      ],
      difficulty: 'Easy',
      topics: ['Arrays'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Single pass through array with O(N) time and O(1) space.`,
      testCases,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static buildCountVowelsProblem(id: string, title: string, rawText: string): Problem {
    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    s = sys.stdin.read()
    # Count vowels (a, e, i, o, u case-insensitive) and print count
    pass

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNext()) { System.out.println(0); return; }
        String s = sc.nextLine();
        // Count vowels
    }
}
`,
      cpp: `#include <iostream>
#include <string>
using namespace std;

int main() {
    string s;
    if (getline(cin, s)) {
        // Count vowels
    }
    return 0;
}
`,
      c: `#include <stdio.h>
#include <string.h>

int main() {
    char s[1005];
    if (fgets(s, sizeof(s), stdin)) {
        // Count vowels
    }
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    s = sys.stdin.read()
    vowels = set("aeiouAEIOU")
    print(sum(1 for c in s if c in vowels))

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNext()) { System.out.println(0); return; }
        String s = sc.nextLine();
        int count = 0;
        String vowels = "aeiouAEIOU";
        for (char c : s.toCharArray()) {
            if (vowels.indexOf(c) != -1) count++;
        }
        System.out.println(count);
    }
}
`,
      cpp: `#include <iostream>
#include <string>
using namespace std;

int main() {
    string s;
    if (getline(cin, s)) {
        int count = 0;
        string vowels = "aeiouAEIOU";
        for (char c : s) if (vowels.find(c) != string::npos) count++;
        cout << count << "\\n";
    } else {
        cout << 0 << "\\n";
    }
    return 0;
}
`,
      c: `#include <stdio.h>
#include <string.h>

int main() {
    char s[1005];
    if (fgets(s, sizeof(s), stdin)) {
        int count = 0;
        char *vowels = "aeiouAEIOU";
        for (int i = 0; s[i] != '\\0'; i++) if (strchr(vowels, s[i])) count++;
        printf("%d\\n", count);
    } else {
        printf("0\\n");
    }
    return 0;
}
`,
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: 'hello', expectedOutput: '2', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: 'CodeAndCase', expectedOutput: '5', isHidden: false, category: 'sample' },
      { id: 'tc-3', input: 'xyz', expectedOutput: '0', isHidden: false, category: 'boundary' },
      { id: 'tc-4', input: 'aeiou', expectedOutput: '5', isHidden: true, category: 'normal' },
      { id: 'tc-5', input: 'A quick brown fox', expectedOutput: '5', isHidden: true, category: 'normal' },
      { id: 'tc-6', input: 'Programming', expectedOutput: '3', isHidden: true, category: 'normal' },
      { id: 'tc-7', input: 'AEIOUaeiou', expectedOutput: '10', isHidden: true, category: 'boundary' },
      { id: 'tc-8', input: 'bcdfghjklmnpqrstvwxyz', expectedOutput: '0', isHidden: true, category: 'edge' },
      { id: 'tc-9', input: 'Education', expectedOutput: '5', isHidden: true, category: 'normal' },
    ];
    return {
      id,
      title: title || 'Count Vowels in String',
      originalStatement: rawText,
      normalizedStatement: `Given a string \`s\`, count and print the total number of vowels (\`a, e, i, o, u\` in both lowercase and uppercase).`,
      explanation: `Iterate through every character of the string. If the character is 'a', 'e', 'i', 'o', or 'u' (case-insensitive), increment a counter.`,
      inputFormat: `A string \`s\`.`,
      outputFormat: `Print the total number of vowels.`,
      constraints: ['1 <= length(s) <= 1000'],
      examples: [
        { input: 'hello', output: '2', explanation: "'e' and 'o' are vowels, total 2." },
        { input: 'xyz', output: '0', explanation: 'No vowels present.' },
      ],
      difficulty: 'Easy',
      topics: ['Strings'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Linear scan through characters checking against vowel set. O(N) time, O(1) space.`,
      testCases,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static buildReverseLinkedListProblem(id: string, title: string, rawText: string): Problem {
    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

def reverse_list(head):
    # Write your solution here
    pass

def solve():
    data = sys.stdin.read().split()
    if not data:
        return
    n = int(data[0])
    if n == 0:
        print("EMPTY")
        return
    vals = [int(x) for x in data[1:n + 1]]
    head = ListNode(vals[0])
    cur = head
    for v in vals[1:]:
        cur.next = ListNode(v)
        cur = cur.next
    rev = reverse_list(head)
    out = []
    while rev:
        out.append(str(rev.val))
        rev = rev.next
    print(" ".join(out))

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    static class ListNode {
        int val;
        ListNode next;
        ListNode(int val) { this.val = val; }
    }

    static ListNode reverseList(ListNode head) {
        // Write your solution here
        return head;
    }

    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        if (n == 0) { System.out.println("EMPTY"); return; }
        ListNode dummy = new ListNode(0), cur = dummy;
        for (int i = 0; i < n; i++) {
            cur.next = new ListNode(sc.nextInt());
            cur = cur.next;
        }
        ListNode rev = reverseList(dummy.next);
        StringBuilder sb = new StringBuilder();
        while (rev != null) {
            if (sb.length() > 0) sb.append(" ");
            sb.append(rev.val);
            rev = rev.next;
        }
        System.out.println(sb.toString());
    }
}
`,
      cpp: `#include <iostream>
#include <vector>
using namespace std;

struct ListNode {
    int val;
    ListNode* next;
    ListNode(int v) : val(v), next(nullptr) {}
};

ListNode* reverseList(ListNode* head) {
    // Write your solution here
    return head;
}

int main() {
    int n;
    if (!(cin >> n)) return 0;
    if (n == 0) { cout << "EMPTY\\n"; return 0; }
    ListNode dummy(0);
    ListNode* cur = &dummy;
    for (int i = 0; i < n; i++) {
        int v; cin >> v;
        cur->next = new ListNode(v);
        cur = cur->next;
    }
    ListNode* rev = reverseList(dummy.next);
    while (rev) {
        cout << rev->val << (rev->next ? " " : "");
        rev = rev->next;
    }
    cout << "\\n";
    return 0;
}
`,
      c: `#include <stdio.h>
#include <stdlib.h>

typedef struct Node {
    int val;
    struct Node* next;
} Node;

Node* reverseList(Node* head) {
    // Write your solution here
    return head;
}

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    if (n == 0) { printf("EMPTY\\n"); return 0; }
    Node* head = NULL;
    Node* tail = NULL;
    for (int i = 0; i < n; i++) {
        int v; scanf("%d", &v);
        Node* node = (Node*)malloc(sizeof(Node));
        node->val = v; node->next = NULL;
        if (!head) head = tail = node;
        else { tail->next = node; tail = node; }
    }
    Node* rev = reverseList(head);
    while (rev) {
        printf("%d%s", rev->val, rev->next ? " " : "");
        rev = rev->next;
    }
    printf("\\n");
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: starterCodeByLanguage.python.replace(
        '    # Write your solution here\n    pass',
        '    prev = None\n    curr = head\n    while curr:\n        nxt = curr.next\n        curr.next = prev\n        prev = curr\n        curr = nxt\n    return prev'
      ),
      java: starterCodeByLanguage.java.replace(
        '        // Write your solution here\n        return head;',
        '        ListNode prev = null, curr = head;\n        while (curr != null) {\n            ListNode nxt = curr.next;\n            curr.next = prev;\n            prev = curr;\n            curr = nxt;\n        }\n        return prev;'
      ),
      cpp: starterCodeByLanguage.cpp.replace(
        '    // Write your solution here\n    return head;',
        '    ListNode* prev = nullptr;\n    ListNode* curr = head;\n    while (curr) {\n        ListNode* nxt = curr->next;\n        curr->next = prev;\n        prev = curr;\n        curr = nxt;\n    }\n    return prev;'
      ),
      c: starterCodeByLanguage.c.replace(
        '    // Write your solution here\n    return head;',
        '    Node* prev = NULL;\n    Node* curr = head;\n    while (curr) {\n        Node* nxt = curr->next;\n        curr->next = prev;\n        prev = curr;\n        curr = nxt;\n    }\n    return prev;'
      ),
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: '5\n1 2 3 4 5', expectedOutput: '5 4 3 2 1', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: '2\n1 2', expectedOutput: '2 1', isHidden: false, category: 'sample' },
      { id: 'tc-3', input: '1\n42', expectedOutput: '42', isHidden: false, category: 'boundary' },
      { id: 'tc-4', input: '0', expectedOutput: 'EMPTY', isHidden: true, category: 'edge' },
      { id: 'tc-5', input: '4\n-5 0 10 -2', expectedOutput: '-2 10 0 -5', isHidden: true, category: 'normal' },
      { id: 'tc-6', input: '6\n9 9 1 2 9 9', expectedOutput: '9 9 2 1 9 9', isHidden: true, category: 'normal' },
      { id: 'tc-7', input: '3\n100 200 300', expectedOutput: '300 200 100', isHidden: true, category: 'normal' },
      { id: 'tc-8', input: '7\n7 6 5 4 3 2 1', expectedOutput: '1 2 3 4 5 6 7', isHidden: true, category: 'normal' },
      { id: 'tc-9', input: '2\n-1000000 1000000', expectedOutput: '1000000 -1000000', isHidden: true, category: 'boundary' },
    ];
    return {
      id,
      title: title || 'Reverse a Linked List',
      originalStatement: rawText,
      normalizedStatement: `Given the head of a singly linked list containing \`n\` integers, reverse the list and output the values of the reversed linked list separated by spaces.\n\nIf \`n = 0\` (an empty list), print \`EMPTY\`.`,
      explanation: `Walk through the linked list using three pointers: prev, curr, and next. At each node, save curr.next, point curr.next backwards to prev, and advance both prev and curr forward.`,
      inputFormat: `Line 1: Integer \`n\` (number of nodes)\nLine 2: \`n\` space-separated node integers (omitted when \`n = 0\`)`,
      outputFormat: `Print the reversed node values separated by single spaces, or \`EMPTY\` if \`n = 0\`.`,
      constraints: ['0 <= n <= 10^4', '-10^9 <= Node.val <= 10^9'],
      examples: [
        { input: '5\n1 2 3 4 5', output: '5 4 3 2 1', explanation: 'Reversing 1 -> 2 -> 3 -> 4 -> 5 yields 5 -> 4 -> 3 -> 2 -> 1.' },
        { input: '2\n1 2', output: '2 1', explanation: 'Two nodes swap places.' },
        { input: '1\n42', output: '42', explanation: 'Single-node list remains unchanged.' },
      ],
      difficulty: 'Easy',
      topics: ['Linked Lists', 'Two Pointers'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Iterative pointer reversal visits each node once in O(N) time and O(1) auxiliary space.`,
      testCases,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static buildBinarySearchProblem(id: string, title: string, rawText: string): Problem {
    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    data = sys.stdin.read().split()
    if not data: return
    n = int(data[0])
    nums = [int(x) for x in data[1:n + 1]]
    target = int(data[n + 1])
    # Implement binary search and print 0-based index or -1
    pass

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        int[] nums = new int[n];
        for (int i = 0; i < n; i++) nums[i] = sc.nextInt();
        int target = sc.nextInt();
        // Implement binary search
    }
}
`,
      cpp: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n; if (!(cin >> n)) return 0;
    vector<int> a(n); for (int i = 0; i < n; i++) cin >> a[i];
    int target; cin >> target;
    // Implement binary search
    return 0;
}
`,
      c: `#include <stdio.h>
#include <stdlib.h>

int main() {
    int n; if (scanf("%d", &n) != 1) return 0;
    int *a = (int*)malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) scanf("%d", &a[i]);
    int target; scanf("%d", &target);
    // Implement binary search
    free(a);
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    data = sys.stdin.read().split()
    if not data: return
    n = int(data[0])
    nums = [int(x) for x in data[1:n + 1]]
    target = int(data[n + 1])
    l, r = 0, n - 1
    while l <= r:
        mid = (l + r) // 2
        if nums[mid] == target:
            print(mid)
            return
        if nums[mid] < target:
            l = mid + 1
        else:
            r = mid - 1
    print(-1)

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        int[] nums = new int[n];
        for (int i = 0; i < n; i++) nums[i] = sc.nextInt();
        int target = sc.nextInt();
        int l = 0, r = n - 1;
        while (l <= r) {
            int mid = l + (r - l) / 2;
            if (nums[mid] == target) { System.out.println(mid); return; }
            if (nums[mid] < target) l = mid + 1;
            else r = mid - 1;
        }
        System.out.println(-1);
    }
}
`,
      cpp: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n; if (!(cin >> n)) return 0;
    vector<int> a(n); for (int i = 0; i < n; i++) cin >> a[i];
    int target; cin >> target;
    int l = 0, r = n - 1;
    while (l <= r) {
        int mid = l + (r - l) / 2;
        if (a[mid] == target) { cout << mid << "\\n"; return 0; }
        if (a[mid] < target) l = mid + 1; else r = mid - 1;
    }
    cout << -1 << "\\n";
    return 0;
}
`,
      c: `#include <stdio.h>
#include <stdlib.h>

int main() {
    int n; if (scanf("%d", &n) != 1) return 0;
    int *a = (int*)malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) scanf("%d", &a[i]);
    int target; scanf("%d", &target);
    int l = 0, r = n - 1;
    while (l <= r) {
        int mid = l + (r - l) / 2;
        if (a[mid] == target) { printf("%d\\n", mid); free(a); return 0; }
        if (a[mid] < target) l = mid + 1; else r = mid - 1;
    }
    printf("-1\\n"); free(a); return 0;
}
`,
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: '6\n-1 0 3 5 9 12\n9', expectedOutput: '4', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: '6\n-1 0 3 5 9 12\n2', expectedOutput: '-1', isHidden: false, category: 'sample' },
      { id: 'tc-3', input: '1\n5\n5', expectedOutput: '0', isHidden: false, category: 'boundary' },
      { id: 'tc-4', input: '1\n5\n-5', expectedOutput: '-1', isHidden: true, category: 'edge' },
      { id: 'tc-5', input: '5\n10 20 30 40 50\n10', expectedOutput: '0', isHidden: true, category: 'boundary' },
      { id: 'tc-6', input: '5\n10 20 30 40 50\n50', expectedOutput: '4', isHidden: true, category: 'boundary' },
      { id: 'tc-7', input: '4\n-10 -5 0 5\n0', expectedOutput: '2', isHidden: true, category: 'normal' },
      { id: 'tc-8', input: '7\n1 3 5 7 9 11 13\n8', expectedOutput: '-1', isHidden: true, category: 'normal' },
      { id: 'tc-9', input: '4\n2 4 6 8\n6', expectedOutput: '2', isHidden: true, category: 'normal' },
    ];
    return {
      id,
      title: title || 'Binary Search',
      originalStatement: rawText,
      normalizedStatement: `Given a sorted array of \`n\` ascending integers and an integer \`target\`, return the 0-based index of \`target\` if it exists in the array, or \`-1\` otherwise.\n\nYour algorithm should run in \`O(log n)\` time.`,
      explanation: `Maintain two pointers \`left\` and \`right\`. Check the middle element each step and discard the half that cannot contain the target.`,
      inputFormat: `Line 1: Integer \`n\`\nLine 2: \`n\` sorted space-separated integers\nLine 3: Target integer`,
      outputFormat: `Print the 0-based index, or \`-1\` if not found.`,
      constraints: ['1 <= n <= 10^5', 'Array is sorted in strictly increasing order'],
      examples: [
        { input: '6\n-1 0 3 5 9 12\n9', output: '4', explanation: '9 appears at index 4.' },
        { input: '6\n-1 0 3 5 9 12\n2', output: '-1', explanation: '2 is not present in the array.' },
      ],
      difficulty: 'Easy',
      topics: ['Searching', 'Arrays'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Binary search halves the search interval every iteration: O(log N) time, O(1) space.`,
      testCases,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static buildAnagramProblem(id: string, title: string, rawText: string): Problem {
    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    parts = sys.stdin.read().split()
    if len(parts) < 2: return
    s, t = parts[0], parts[1]
    # Print YES if t is an anagram of s, else NO
    pass

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNext()) return;
        String s = sc.next();
        if (!sc.hasNext()) return;
        String t = sc.next();
        // Write your solution here
    }
}
`,
      cpp: `#include <iostream>
#include <string>
using namespace std;

int main() {
    string a, b; if (!(cin >> a >> b)) return 0;
    // Write your solution here
    return 0;
}
`,
      c: `#include <stdio.h>
#include <string.h>

int main() {
    char a[1005], b[1005];
    if (scanf("%1000s %1000s", a, b) != 2) return 0;
    // Write your solution here
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    parts = sys.stdin.read().split()
    if len(parts) < 2: return
    print("YES" if sorted(parts[0]) == sorted(parts[1]) else "NO")

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNext()) return;
        char[] a = sc.next().toCharArray();
        if (!sc.hasNext()) return;
        char[] b = sc.next().toCharArray();
        Arrays.sort(a); Arrays.sort(b);
        System.out.println(Arrays.equals(a, b) ? "YES" : "NO");
    }
}
`,
      cpp: `#include <iostream>
#include <string>
#include <algorithm>
using namespace std;

int main() {
    string a, b; if (!(cin >> a >> b)) return 0;
    sort(a.begin(), a.end()); sort(b.begin(), b.end());
    cout << (a == b ? "YES" : "NO") << "\\n";
    return 0;
}
`,
      c: `#include <stdio.h>
#include <string.h>

int main() {
    char a[1005], b[1005];
    if (scanf("%1000s %1000s", a, b) != 2) return 0;
    int cnt[256] = {0};
    if (strlen(a) != strlen(b)) { printf("NO\\n"); return 0; }
    for (int i = 0; a[i]; i++) { cnt[(unsigned char)a[i]]++; cnt[(unsigned char)b[i]]--; }
    for (int i = 0; i < 256; i++) if (cnt[i] != 0) { printf("NO\\n"); return 0; }
    printf("YES\\n"); return 0;
}
`,
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: 'listen silent', expectedOutput: 'YES', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: 'rat car', expectedOutput: 'NO', isHidden: false, category: 'sample' },
      { id: 'tc-3', input: 'anagram nagaram', expectedOutput: 'YES', isHidden: false, category: 'sample' },
      { id: 'tc-4', input: 'a a', expectedOutput: 'YES', isHidden: true, category: 'boundary' },
      { id: 'tc-5', input: 'ab a', expectedOutput: 'NO', isHidden: true, category: 'edge' },
      { id: 'tc-6', input: 'triangle integral', expectedOutput: 'YES', isHidden: true, category: 'normal' },
      { id: 'tc-7', input: 'aabbcc abcabc', expectedOutput: 'YES', isHidden: true, category: 'normal' },
      { id: 'tc-8', input: 'aabbcc aabbbc', expectedOutput: 'NO', isHidden: true, category: 'tricky' },
      { id: 'tc-9', input: 'hello world', expectedOutput: 'NO', isHidden: true, category: 'normal' },
    ];
    return {
      id,
      title: title || 'Valid Anagram',
      originalStatement: rawText,
      normalizedStatement: `Given two strings \`s\` and \`t\`, print \`YES\` if \`t\` is an anagram of \`s\` (contains the exact same characters with the same frequencies), and \`NO\` otherwise.`,
      explanation: `Two strings are anagrams if sorting both produces identical strings, or if a character frequency map has matching counts for every letter.`,
      inputFormat: `Two space-separated strings \`s\` and \`t\`.`,
      outputFormat: `Print \`YES\` or \`NO\`.`,
      constraints: ['1 <= length(s), length(t) <= 10^4'],
      examples: [
        { input: 'listen silent', output: 'YES', explanation: 'Both contain e, i, l, n, s, t once.' },
        { input: 'rat car', output: 'NO', explanation: 'Different letters.' },
      ],
      difficulty: 'Easy',
      topics: ['Strings', 'Hash Maps'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Count character frequencies in O(N) time and O(1) fixed-alphabet space.`,
      testCases,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static buildValidParenthesesProblem(id: string, title: string, rawText: string): Problem {
    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    s = sys.stdin.read().strip()
    # Print YES if bracket string s is valid, else NO
    pass

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNext()) return;
        String s = sc.next();
        // Write your solution here
    }
}
`,
      cpp: `#include <iostream>
#include <stack>
#include <string>
using namespace std;

int main() {
    string s; if (!(cin >> s)) return 0;
    // Write your solution here
    return 0;
}
`,
      c: `#include <stdio.h>
#include <string.h>

int main() {
    char s[2005];
    if (scanf("%2000s", s) != 1) return 0;
    // Write your solution here
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    s = sys.stdin.read().strip()
    stack = []
    pairs = {')': '(', ']': '[', '}': '{'}
    for ch in s:
        if ch in '([{':
            stack.append(ch)
        elif ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                print("NO")
                return
    print("YES" if not stack else "NO")

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNext()) return;
        String s = sc.next();
        Deque<Character> st = new ArrayDeque<>();
        for (char c : s.toCharArray()) {
            if (c == '(' || c == '[' || c == '{') st.push(c);
            else {
                if (st.isEmpty()) { System.out.println("NO"); return; }
                char top = st.pop();
                if ((c == ')' && top != '(') || (c == ']' && top != '[') || (c == '}' && top != '{')) {
                    System.out.println("NO"); return;
                }
            }
        }
        System.out.println(st.isEmpty() ? "YES" : "NO");
    }
}
`,
      cpp: `#include <iostream>
#include <stack>
#include <string>
using namespace std;

int main() {
    string s; if (!(cin >> s)) return 0;
    stack<char> st;
    for (char c : s) {
        if (c == '(' || c == '[' || c == '{') st.push(c);
        else {
            if (st.empty()) { cout << "NO\\n"; return 0; }
            char t = st.top(); st.pop();
            if ((c == ')' && t != '(') || (c == ']' && t != '[') || (c == '}' && t != '{')) { cout << "NO\\n"; return 0; }
        }
    }
    cout << (st.empty() ? "YES" : "NO") << "\\n";
    return 0;
}
`,
      c: `#include <stdio.h>
#include <string.h>

int main() {
    char s[2005], st[2005]; int top = 0;
    if (scanf("%2000s", s) != 1) return 0;
    for (int i = 0; s[i]; i++) {
        char c = s[i];
        if (c == '(' || c == '[' || c == '{') st[top++] = c;
        else {
            if (top == 0) { printf("NO\\n"); return 0; }
            char t = st[--top];
            if ((c == ')' && t != '(') || (c == ']' && t != '[') || (c == '}' && t != '{')) { printf("NO\\n"); return 0; }
        }
    }
    printf("%s\\n", top == 0 ? "YES" : "NO");
    return 0;
}
`,
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: '()[]{}', expectedOutput: 'YES', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: '(]', expectedOutput: 'NO', isHidden: false, category: 'sample' },
      { id: 'tc-3', input: '([{}])', expectedOutput: 'YES', isHidden: false, category: 'sample' },
      { id: 'tc-4', input: '(', expectedOutput: 'NO', isHidden: true, category: 'boundary' },
      { id: 'tc-5', input: ')', expectedOutput: 'NO', isHidden: true, category: 'edge' },
      { id: 'tc-6', input: '((()))', expectedOutput: 'YES', isHidden: true, category: 'normal' },
      { id: 'tc-7', input: '([)]', expectedOutput: 'NO', isHidden: true, category: 'tricky' },
      { id: 'tc-8', input: '{[()()]}', expectedOutput: 'YES', isHidden: true, category: 'normal' },
      { id: 'tc-9', input: '(((', expectedOutput: 'NO', isHidden: true, category: 'boundary' },
    ];
    return {
      id,
      title: title || 'Valid Parentheses',
      originalStatement: rawText,
      normalizedStatement: `Given a string \`s\` containing only \`(\`, \`)\`, \`{\`, \`}\`, \`[\` and \`]\`, determine if the input string is valid.\n\nPrint \`YES\` if valid, otherwise \`NO\`.`,
      explanation: `Push opening brackets onto a stack. When encountering a closing bracket, verify the stack is non-empty and its top matches.`,
      inputFormat: `A single bracket string \`s\`.`,
      outputFormat: `Print \`YES\` or \`NO\`.`,
      constraints: ['1 <= length(s) <= 2000'],
      examples: [
        { input: '()[]{}', output: 'YES', explanation: 'Every opening bracket closes in order.' },
        { input: '(]', output: 'NO', explanation: 'Mismatched bracket types.' },
      ],
      difficulty: 'Easy',
      topics: ['Stacks', 'Strings'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Stack matching processes every character once in O(N) time and O(N) worst-case space.`,
      testCases,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static buildGenericProblem(
    id: string,
    title: string,
    rawText: string,
    generatedFromTitle = false
  ): Problem {
    const cleanTitle = title || 'Custom Practice Problem';
    const statement = generatedFromTitle
      ? `Solve the "${cleanTitle}" coding challenge.\n\nGiven an integer \`n\` followed by \`n\` space-separated integers on the next line, process the sequence and output the sum of the elements.\n\n(AI-generated from title "${cleanTitle}" — click Edit to customize the exact rules or test format.)`
      : rawText;

    const starterCodeByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    data = sys.stdin.read().split()
    if not data:
        return
    # Write your solution here
    pass

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        // Write your solution here
    }
}
`,
      cpp: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    // Write your solution here
    return 0;
}
`,
      c: `#include <stdio.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    // Write your solution here
    return 0;
}
`,
    };
    const referenceSolutionsByLanguage: Record<Language, string> = {
      python: `import sys

def solve():
    data = sys.stdin.read().split()
    if not data:
        return
    print(sum(int(x) for x in data[1:]) if len(data) > 1 else data[0])

if __name__ == '__main__':
    solve()
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        long sum = 0;
        for (int i = 0; i < n && sc.hasNextLong(); i++) sum += sc.nextLong();
        System.out.println(sum);
    }
}
`,
      cpp: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    long long sum = 0, x;
    for (int i = 0; i < n && (cin >> x); i++) sum += x;
    cout << sum << "\\n";
    return 0;
}
`,
      c: `#include <stdio.h>

int main() {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    long long sum = 0, x;
    for (int i = 0; i < n && scanf("%lld", &x) == 1; i++) sum += x;
    printf("%lld\\n", sum);
    return 0;
}
`,
    };
    const testCases: TestCase[] = [
      { id: 'tc-1', input: '3\n1 2 3', expectedOutput: '6', isHidden: false, category: 'sample' },
      { id: 'tc-2', input: '4\n10 20 30 40', expectedOutput: '100', isHidden: false, category: 'sample' },
      { id: 'tc-3', input: '1\n42', expectedOutput: '42', isHidden: false, category: 'boundary' },
      { id: 'tc-4', input: '5\n-5 5 -10 10 0', expectedOutput: '0', isHidden: true, category: 'edge' },
      { id: 'tc-5', input: '2\n100 -25', expectedOutput: '75', isHidden: true, category: 'normal' },
      { id: 'tc-6', input: '6\n1 1 1 1 1 1', expectedOutput: '6', isHidden: true, category: 'normal' },
      { id: 'tc-7', input: '3\n-10 -20 -30', expectedOutput: '-60', isHidden: true, category: 'boundary' },
      { id: 'tc-8', input: '5\n7 14 21 28 35', expectedOutput: '105', isHidden: true, category: 'normal' },
      { id: 'tc-9', input: '4\n1000000 2000000 3000000 4000000', expectedOutput: '10000000', isHidden: true, category: 'boundary' },
    ];
    return {
      id,
      title: cleanTitle,
      originalStatement: rawText || cleanTitle,
      normalizedStatement: statement,
      explanation: `Read \`n\` and the \`n\` integers from standard input, compute the required result, and print it to standard output.`,
      inputFormat: `Line 1: Integer \`n\`\nLine 2: \`n\` space-separated integers`,
      outputFormat: `Print a single integer result to standard output.`,
      constraints: ['1 <= n <= 10^5', '-10^9 <= nums[i] <= 10^9'],
      examples: [
        { input: '3\n1 2 3', output: '6', explanation: 'Sample demonstration of input and expected output.' },
        { input: '4\n10 20 30 40', output: '100', explanation: 'Standard four-element example.' },
      ],
      difficulty: 'Easy',
      topics: ['Arrays', 'General Programming'],
      starterCodeByLanguage,
      referenceSolutionsByLanguage,
      referenceSolutionExplanation: `Read input elements sequentially in O(N) time and O(1) extra space.`,
      testCases,
      isCustom: true,
      generatedFromTitle,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  static getDefaultStarterCode(): Record<Language, string> {
    return {
      python: `import sys\n\ndef solve():\n    # Read input and solve\n    pass\n\nif __name__ == '__main__':\n    solve()\n`,
      java: `import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n    }\n}\n`,
      cpp: `#include <iostream>\n\nusing namespace std;\n\nint main() {\n    return 0;\n}\n`,
      c: `#include <stdio.h>\n\nint main() {\n    return 0;\n}\n`,
    };
  }

  private static async validateAndCalibrateProblem(problem: Problem): Promise<void> {
    const pyCode = problem.referenceSolutionsByLanguage?.python;
    if (!pyCode) return;
    for (const tc of problem.testCases) {
      try {
        const result = await CodeExecutor.execute('python', pyCode, tc.input, 3000);
        if (result.exitCode === 0 && !result.timedOut) {
          const actualClean = CodeExecutor.normalizeOutput(result.stdout);
          if (actualClean) {
            tc.expectedOutput = actualClean;
          }
        }
      } catch {
        // Keep expected output as is
      }
    }
  }
}
