import { CONFIG } from '../config.js';
import { Database } from '../db/database.js';
import { Language } from '../types/index.js';

export interface ExplainErrorInput {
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
}

export interface ExplainErrorResult {
  explanation: string;
  nudge: string;
  source: 'ai' | 'diagnostic';
}

export class ErrorExplainerService {
  static async explain(input: ExplainErrorInput): Promise<ExplainErrorResult> {
    const problem = input.problemId ? Database.getRawProblem(input.problemId) : null;
    const apiKey = input.geminiApiKey || CONFIG.GEMINI_API_KEY;

    if (apiKey) {
      try {
        return await this.explainWithGemini(input, problem?.title, problem?.normalizedStatement, apiKey);
      } catch (err: any) {
        console.warn('[ErrorExplainer] Gemini call failed, falling back to diagnostic analyzer:', err.message);
      }
    }

    return this.explainOffline(input, problem?.title);
  }

  private static async explainWithGemini(
    input: ExplainErrorInput,
    title: string | undefined,
    statement: string | undefined,
    apiKey: string
  ): Promise<ExplainErrorResult> {
    const prompt = `You are a friendly programming tutor helping a beginner debug their code.
NEVER write or reveal the complete solution code. Give ONLY a short, friendly explanation of what went wrong and one helpful nudge.

Problem: ${title || 'Coding Practice Problem'}
Statement summary: ${(statement || '').slice(0, 600)}
Language: ${input.language}
Failure category: ${input.failureCategory || 'Error'}
Line number: ${input.line ?? 'unknown'}
Error / diagnostic message: ${(input.errorMessage || '').slice(0, 800)}
${
  input.isHidden
    ? 'Note: This failed on a hidden test case. Do NOT reveal any hidden test details.'
    : `Sample Input: ${(input.input || '').slice(0, 200)}\nExpected Output: ${(input.expectedOutput || '').slice(0, 200)}\nActual Output: ${(input.actualOutput || '').slice(0, 200)}`
}

Student Code:
\`\`\`${input.language}
${(input.code || '').slice(0, 3000)}
\`\`\`

Return ONLY valid JSON:
{
  "explanation": "2-3 concise beginner-friendly sentences explaining the error or mismatch without giving away the answer.",
  "nudge": "1 concrete, encouraging next step the student can try right now."
}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini error ${response.status}`);
    }

    const data: any = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty AI response');

    const parsed = JSON.parse(text.replace(/^```json\n/, '').replace(/\n```$/, '').trim());
    return {
      explanation: String(parsed.explanation || 'Something in your code caused this check to fail.'),
      nudge: String(parsed.nudge || 'Inspect the failing line and trace through your variables step by step.'),
      source: 'ai',
    };
  }

  private static explainOffline(input: ExplainErrorInput, title?: string): ExplainErrorResult {
    const errText = (input.errorMessage || '').trim();
    const errLower = errText.toLowerCase();
    const cat = (input.failureCategory || '').toLowerCase();
    const lineHint = input.line ? ` around line ${input.line}` : '';

    if (cat.includes('compilation') || errLower.includes('syntaxerror') || errLower.includes('error:')) {
      if (errLower.includes('syntaxerror') || errLower.includes('expected \':\'')) {
        return {
          explanation: `Python found a syntax issue${lineHint} before it could run your program—often a missing colon (:), unmatched bracket, or unexpected indentation.`,
          nudge: `Check line ${input.line || 'where the error points'} and the line right above it for missing colons or unclosed parentheses.`,
          source: 'diagnostic',
        };
      }
      if (errLower.includes("expected ';'") || errLower.includes("';' expected")) {
        return {
          explanation: `The ${input.language.toUpperCase()} compiler hit a missing semicolon or unexpected token${lineHint}.`,
          nudge: `Look at the end of line ${input.line ? Math.max(1, input.line - 1) : 'the previous line'} and line ${input.line || ''} to make sure every statement ends with ';'.`,
          source: 'diagnostic',
        };
      }
      if (errLower.includes('undeclared') || errLower.includes('cannot find symbol') || errLower.includes('not defined')) {
        return {
          explanation: `A variable, function, or type name used${lineHint} wasn't declared or imported first.`,
          nudge: `Double-check spelling/capitalization and make sure you declared the variable or included the right header/import at the top.`,
          source: 'diagnostic',
        };
      }
      return {
        explanation: `Your ${input.language.toUpperCase()} code didn't compile${lineHint}: ${errText.split('\n')[0] || 'syntax or type mismatch'}.`,
        nudge: `Read the first compiler message carefully—fixing the earliest line error often clears all follow-up messages.`,
        source: 'diagnostic',
      };
    }

    if (cat.includes('time limit') || errLower.includes('timed out')) {
      return {
        explanation: `Your program ran longer than the 5-second limit${title ? ` on "${title}"` : ''}. This usually happens when a loop never terminates or an algorithm does too much repeated work.`,
        nudge: `Check your while/for loop conditions to ensure loop variables always move toward the exit condition, and avoid nested loops where a single pass works.`,
        source: 'diagnostic',
      };
    }

    if (cat.includes('runtime') || errLower.includes('traceback') || errLower.includes('exception')) {
      if (errLower.includes('indexerror') || errLower.includes('out of bounds') || errLower.includes('segmentation fault')) {
        return {
          explanation: `Your code crashed${lineHint} while trying to access an index or memory slot outside the valid range.`,
          nudge: `Verify your array/list length before indexing (especially for empty or 1-element inputs) and check if you used <= instead of < in a loop.`,
          source: 'diagnostic',
        };
      }
      if (errLower.includes('valueerror') || errLower.includes('nosuchelementexception') || errLower.includes('eof')) {
        return {
          explanation: `Your program tried to read or convert input${lineHint} that wasn't present or wasn't in the expected format.`,
          nudge: `Check how many lines/tokens the Input Format specifies, and guard against empty input before calling int() or nextInt().`,
          source: 'diagnostic',
        };
      }
      if (errLower.includes('zerodivision') || errLower.includes('arithmeticexception')) {
        return {
          explanation: `Your code attempted to divide or take modulo by zero${lineHint}.`,
          nudge: `Add a guard before dividing or taking '%' so divisors are never 0.`,
          source: 'diagnostic',
        };
      }
      return {
        explanation: `Your program compiled and started running, but crashed${lineHint} with a runtime error.`,
        nudge: `Trace your code with the failing input using "Run code" and print intermediate values right before line ${input.line || 'the crash'}.`,
        source: 'diagnostic',
      };
    }

    if (input.isHidden) {
      return {
        explanation: `Your solution passed the visible check(s) or ran without crashing, but produced a different answer on a hidden boundary or edge test case.`,
        nudge: `Test edge cases in "Custom Run / STDIN": minimum allowed values, 0 or negative numbers (if permitted), single-element inputs, or duplicate values.`,
        source: 'diagnostic',
      };
    }

    const exp = (input.expectedOutput ?? '').trim();
    const act = (input.actualOutput ?? '').trim();

    if (!act) {
      return {
        explanation: `Your program exited cleanly, but printed nothing when "${exp}" was expected.`,
        nudge: `Make sure your output statement (print / println / cout / printf) is actually reached and not skipped by an early return or condition.`,
        source: 'diagnostic',
      };
    }

    if (exp.toLowerCase() === act.toLowerCase() && exp !== act) {
      return {
        explanation: `Your logic produced the right word ("${act}"), but the capitalization doesn't match the expected "${exp}".`,
        nudge: `Match the exact uppercase/lowercase spelling required by the Output Format ("${exp}").`,
        source: 'diagnostic',
      };
    }

    if (exp.replace(/\s+/g, '') === act.replace(/\s+/g, '') && exp !== act) {
      return {
        explanation: `Your values match, but spacing or newlines differ from what the judge expects.`,
        nudge: `Check whether the Output Format asks for space-separated values on one line or one value per line.`,
        source: 'diagnostic',
      };
    }

    return {
      explanation: `For input "${(input.input || '').replace(/\n/g, ' | ').slice(0, 60)}", your program printed "${act.slice(0, 60)}" instead of "${exp.slice(0, 60)}".`,
      nudge: `Walk through your logic by hand on that exact input using "Custom Run / STDIN"—check off-by-one boundaries, initial values, and branch conditions.`,
      source: 'diagnostic',
    };
  }
}
