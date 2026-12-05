import { Router } from 'express';
import { Database } from '../db/database.js';
import { SolutionVault } from '../services/solutionVault.js';
import { Language } from '../types/index.js';

const router = Router();
const VALID_LANGS: Language[] = ['python', 'java', 'cpp', 'c'];

router.post('/unlock-status', (req, res) => {
  try {
    const { problemId, language, code, unlockToken } = req.body;
    if (!problemId || !language || !code) {
      return res.status(400).json({ success: false, error: 'Missing parameters' });
    }
    const codeHash = SolutionVault.computeCodeHash(code);
    const tokenValid = unlockToken
      ? SolutionVault.verifyUnlockToken(unlockToken, problemId, language, codeHash)
      : false;
    const dbUnlocked = Database.isUnlocked(problemId, language, codeHash);
    const isUnlocked = tokenValid || dbUnlocked;
    res.json({
      success: true,
      unlocked: isUnlocked,
      codeHash,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/reveal', (req, res) => {
  try {
    const { problemId, language, code, unlockToken } = req.body;
    if (!problemId || !language || !code) {
      return res.status(400).json({
        success: false,
        error: 'Problem ID, language, and current code are required.',
      });
    }
    if (!VALID_LANGS.includes(language)) {
      return res.status(400).json({ success: false, error: `Unsupported language: ${language}` });
    }
    const codeHash = SolutionVault.computeCodeHash(code);
    const tokenValid = unlockToken
      ? SolutionVault.verifyUnlockToken(unlockToken, problemId, language, codeHash)
      : false;
    const dbUnlocked = Database.isUnlocked(problemId, language, codeHash);
    if (!tokenValid && !dbUnlocked) {
      return res.status(403).json({
        success: false,
        locked: true,
        error:
          'Solution is locked. You must pass 100% of the required test cases with your exact current code to unlock.',
      });
    }
    const rawProblem = Database.getRawProblem(problemId);
    if (!rawProblem) {
      return res.status(404).json({ success: false, error: 'Problem not found' });
    }
    const solutionCode = rawProblem.referenceSolutionsByLanguage?.[language as Language];
    if (!solutionCode) {
      return res.status(404).json({
        success: false,
        error: `Reference solution for language '${language}' is not available for this problem.`,
      });
    }
    res.json({
      success: true,
      unlocked: true,
      language,
      solutionCode,
      explanation: rawProblem.referenceSolutionExplanation || 'Official reference solution.',
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
