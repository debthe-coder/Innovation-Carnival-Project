import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { CONFIG } from './config.js';
import { Database } from './db/database.js';
import problemsRouter from './routes/problems.js';
import executeRouter from './routes/execute.js';
import solutionsRouter from './routes/solutions.js';
import draftsRouter from './routes/drafts.js';
import progressRouter from './routes/progress.js';
import profileRouter from './routes/profile.js';
import notesRouter from './routes/notes.js';

const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));

Database.getDb();

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'Code&Case',
    timestamp: new Date().toISOString(),
    problemsCount: Database.getProblemCount(),
  });
});

app.use('/api/problems', problemsRouter);
app.use('/api/execute', executeRouter);
app.use('/api/solutions', solutionsRouter);
app.use('/api/drafts', draftsRouter);
app.use('/api/progress', progressRouter);
app.use('/api/profile', profileRouter);
app.use('/api/notes', notesRouter);

const clientDistPath = path.resolve(process.cwd(), 'client', 'dist');
const altClientDist = path.resolve(process.cwd(), '..', 'client', 'dist');
const staticPath = fs.existsSync(clientDistPath)
  ? clientDistPath
  : fs.existsSync(altClientDist)
    ? altClientDist
    : null;

if (staticPath) {
  console.log(`[Code&Case Server] Serving frontend static assets from: ${staticPath}`);
  app.use(express.static(staticPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(staticPath, 'index.html'));
  });
}

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({
    success: false,
    error: err.message || 'Internal server error',
  });
});

const PORT = CONFIG.PORT;
app.listen(PORT, () => {
  console.log(`[Code&Case Server] Running on http://localhost:${PORT}`);
  console.log(`[Code&Case Server] Total problems in DB: ${Database.getProblemCount()}`);
});

export default app;
