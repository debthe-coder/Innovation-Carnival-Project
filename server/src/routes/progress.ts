import { Router } from 'express';
import { Database } from '../db/database.js';

const router = Router();

router.get('/', (_req, res) => {
  try {
    const progressMap = Database.getAllProgress();
    res.json({ success: true, progress: progressMap });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/reset', (_req, res) => {
  try {
    Database.resetProgress();
    res.json({ success: true, message: 'Progress reset successfully.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/solve-time', (req, res) => {
  try {
    const { problemId, solveSeconds } = req.body;
    if (!problemId || typeof solveSeconds !== 'number' || Number.isNaN(solveSeconds)) {
      return res.status(400).json({ success: false, error: 'problemId and numeric solveSeconds are required.' });
    }
    const progress = Database.saveSolveTime(String(problemId), solveSeconds);
    res.json({ success: true, progress });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/:problemId', (req, res) => {
  try {
    const progress = Database.getProgress(req.params.problemId);
    res.json({ success: true, progress });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
