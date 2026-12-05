import { Router } from 'express';
import { TestRunnerService } from '../services/testRunner.js';
import { ErrorExplainerService } from '../services/errorExplainer.js';
import { Language } from '../types/index.js';

const router = Router();
const VALID_LANGS: Language[] = ['python', 'java', 'cpp', 'c'];

router.post('/run', async (req, res) => {
  try {
    const { language, code, customInput } = req.body;
    if (!language || !code) {
      return res.status(400).json({ success: false, error: 'Language and code are required.' });
    }
    if (!VALID_LANGS.includes(language)) {
      return res.status(400).json({ success: false, error: `Unsupported language: ${language}` });
    }
    const result = await TestRunnerService.runSingleExecution(language, code, customInput ?? '');
    res.json({ success: true, result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/test', async (req, res) => {
  try {
    const { problemId, language, code } = req.body;
    if (!problemId || !language || !code) {
      return res.status(400).json({
        success: false,
        error: 'Problem ID, language, and code are required.',
      });
    }
    if (!VALID_LANGS.includes(language)) {
      return res.status(400).json({ success: false, error: `Unsupported language: ${language}` });
    }
    const testResults = await TestRunnerService.runFullTestSuite(problemId, language, code);
    res.json({ success: true, data: testResults });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/explain-error', async (req, res) => {
  try {
    const {
      problemId,
      language,
      code,
      failureCategory,
      errorMessage,
      line,
      isHidden,
      input,
      expectedOutput,
      actualOutput,
      geminiApiKey,
    } = req.body;

    if (!language || typeof code !== 'string') {
      return res.status(400).json({ success: false, error: 'Language and code are required.' });
    }
    if (!VALID_LANGS.includes(language)) {
      return res.status(400).json({ success: false, error: `Unsupported language: ${language}` });
    }

    const explanation = await ErrorExplainerService.explain({
      problemId,
      language,
      code,
      failureCategory,
      errorMessage,
      line: typeof line === 'number' ? line : undefined,
      isHidden: Boolean(isHidden),
      input: isHidden ? undefined : input,
      expectedOutput: isHidden ? undefined : expectedOutput,
      actualOutput: isHidden ? undefined : actualOutput,
      geminiApiKey,
    });

    res.json({ success: true, ...explanation });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Failed to explain error.' });
  }
});

export default router;
