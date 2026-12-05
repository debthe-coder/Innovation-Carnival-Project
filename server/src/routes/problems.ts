import { Router } from 'express';
import crypto from 'crypto';
import { Database } from '../db/database.js';
import { AIProblemParser } from '../services/aiParser.js';
import { Problem } from '../types/index.js';

const router = Router();

router.get('/', (req, res) => {
  try {
    const { search, difficulty, topic, isCustom } = req.query;
    const isCustomBool = isCustom !== undefined ? isCustom === 'true' : undefined;
    const problems = Database.listProblems({
      search: search ? String(search) : undefined,
      difficulty: difficulty ? String(difficulty) : undefined,
      topic: topic ? String(topic) : undefined,
      isCustom: isCustomBool,
    });
    res.json({ success: true, count: problems.length, problems });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/export/custom', (_req, res) => {
  try {
    const customProblems = Database.listCustomProblemsRaw();
    const notes = Database.getAllNotes();
    res.json({
      success: true,
      exportedAt: new Date().toISOString(),
      version: 2,
      problems: customProblems,
      notes,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/import', (req, res) => {
  try {
    const payload = Array.isArray(req.body) ? req.body : req.body?.problems;
    const notesPayload =
      !Array.isArray(req.body) && req.body?.notes && typeof req.body.notes === 'object'
        ? (req.body.notes as Record<string, string>)
        : {};
    if (!Array.isArray(payload) || payload.length === 0) {
      return res.status(400).json({ success: false, error: 'JSON must contain a non-empty "problems" array.' });
    }
    const imported = [];
    for (const item of payload) {
      if (!item || typeof item !== 'object' || !item.title || !item.normalizedStatement) {
        continue;
      }
      const id = item.id && typeof item.id === 'string' ? item.id : `cust-${crypto.randomUUID().slice(0, 8)}`;
      const problem: Problem = {
        id,
        title: String(item.title),
        originalStatement: item.originalStatement ? String(item.originalStatement) : String(item.normalizedStatement),
        normalizedStatement: String(item.normalizedStatement),
        explanation: String(item.explanation || ''),
        inputFormat: String(item.inputFormat || 'Read from standard input.'),
        outputFormat: String(item.outputFormat || 'Print to standard output.'),
        constraints: Array.isArray(item.constraints) ? item.constraints.map(String) : [],
        examples: Array.isArray(item.examples) ? item.examples : [],
        starterCodeByLanguage: item.starterCodeByLanguage || { python: '', java: '', cpp: '', c: '' },
        referenceSolutionsByLanguage: item.referenceSolutionsByLanguage || { python: '', java: '', cpp: '', c: '' },
        referenceSolutionExplanation: item.referenceSolutionExplanation ? String(item.referenceSolutionExplanation) : '',
        testCases: Array.isArray(item.testCases) ? item.testCases : [],
        difficulty: ['Easy', 'Medium', 'Hard'].includes(item.difficulty) ? item.difficulty : 'Medium',
        topics: Array.isArray(item.topics) ? item.topics.map(String) : ['Custom'],
        isCustom: true,
        generatedFromTitle: Boolean(item.generatedFromTitle),
        createdAt: item.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      Database.saveProblem(problem);
      if (typeof item.note === 'string' && item.note.trim()) {
        Database.saveNote(id, item.note);
      } else if (typeof notesPayload[id] === 'string' && notesPayload[id].trim()) {
        Database.saveNote(id, notesPayload[id]);
      }
      imported.push(Database.toPublicProblem(problem));
    }
    for (const [pid, content] of Object.entries(notesPayload)) {
      if (typeof content === 'string' && content.trim()) {
        Database.saveNote(pid, content);
      }
    }
    if (imported.length === 0) {
      return res.status(400).json({ success: false, error: 'No valid problems found in JSON file.' });
    }
    res.json({ success: true, importedCount: imported.length, problems: imported });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/:id', (req, res) => {
  try {
    const problem = Database.getPublicProblem(req.params.id);
    if (!problem) {
      return res.status(404).json({ success: false, error: 'Problem not found' });
    }
    res.json({ success: true, problem });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/analyze', async (req, res) => {
  try {
    const { rawText, customTitle, geminiApiKey } = req.body;
    const cleanRaw = typeof rawText === 'string' ? rawText.trim() : '';
    const cleanTitle = typeof customTitle === 'string' ? customTitle.trim() : '';

    if (!cleanRaw && !cleanTitle) {
      return res.status(400).json({
        success: false,
        error: 'Enter a problem name or paste a full problem statement.',
      });
    }

    const analyzedProblem = await AIProblemParser.analyzeProblem({
      rawText: cleanRaw,
      customTitle: cleanTitle || undefined,
      geminiApiKey,
    });

    Database.saveProblem(analyzedProblem);
    const publicProblem = Database.toPublicProblem(analyzedProblem);
    res.json({ success: true, problem: publicProblem });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Failed to analyze problem.' });
  }
});

router.post('/', (req, res) => {
  try {
    const problemData = req.body;
    if (!problemData.id || !problemData.title) {
      return res.status(400).json({ success: false, error: 'Problem id and title are required.' });
    }
    const existing = Database.getRawProblem(problemData.id);
    if (existing) {
      if (!problemData.referenceSolutionsByLanguage) {
        problemData.referenceSolutionsByLanguage = existing.referenceSolutionsByLanguage;
      }
      if (!problemData.testCases || problemData.testCases.some((tc: any) => tc.expectedOutput === undefined)) {
        problemData.testCases = existing.testCases;
      }
      problemData.isCustom = problemData.isCustom ?? existing.isCustom ?? true;
      problemData.generatedFromTitle = problemData.generatedFromTitle ?? existing.generatedFromTitle ?? false;
    } else {
      problemData.isCustom = true;
    }
    Database.saveProblem(problemData);
    const publicProblem = Database.toPublicProblem(problemData);
    res.json({ success: true, problem: publicProblem });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  try {
    const success = Database.deleteProblem(req.params.id);
    if (!success) {
      return res.status(404).json({ success: false, error: 'Problem not found' });
    }
    res.json({ success: true, message: 'Problem deleted successfully.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
