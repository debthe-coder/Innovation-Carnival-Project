import { Router } from 'express';
import { Database } from '../db/database.js';

const router = Router();

router.get('/', (_req, res) => {
  try {
    const profile = Database.getProfileState<Record<string, any>>('default');
    res.json({ success: true, profile });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/', (req, res) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, error: 'Invalid profile payload' });
    }
    Database.setProfileState('default', payload);
    res.json({ success: true, profile: payload });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
