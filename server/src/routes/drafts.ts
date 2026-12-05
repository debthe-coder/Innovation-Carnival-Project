import { Router } from 'express';
import { Database } from '../db/database.js';

const router = Router();

router.get('/:problemId/:language', (req, res) => {
  try {
    const { problemId, language } = req.params;
    const code = Database.getDraft(problemId, language);
    res.json({ success: true, code });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/:problemId/:language', (req, res) => {
  try {
    const { problemId, language } = req.params;
    const { code } = req.body;
    if (typeof code !== 'string') {
      return res.status(400).json({ success: false, error: 'Code must be a string' });
    }
    Database.saveDraft(problemId, language, code);
    res.json({ success: true, message: 'Draft saved' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
