import { Router } from 'express';
import { Database } from '../db/database.js';

const router = Router();

router.get('/', (_req, res) => {
  try {
    const notes = Database.getAllNotes();
    res.json({ success: true, notes });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/:problemId', (req, res) => {
  try {
    const content = Database.getNote(req.params.problemId);
    res.json({ success: true, content });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/:problemId', (req, res) => {
  try {
    const { content } = req.body;
    if (typeof content !== 'string') {
      return res.status(400).json({ success: false, error: 'Note content must be a string' });
    }
    Database.saveNote(req.params.problemId, content);
    res.json({ success: true, content });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
