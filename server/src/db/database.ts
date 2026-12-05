import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import { CONFIG } from '../config.js';
import { Problem, PublicProblem, UserProgress } from '../types/index.js';

export class Database {
  private static instance: DatabaseSync | null = null;

  static getDb(): DatabaseSync {
    if (!this.instance) {
      if (!fs.existsSync(CONFIG.DATA_DIR)) {
        fs.mkdirSync(CONFIG.DATA_DIR, { recursive: true });
      }
      this.instance = new DatabaseSync(CONFIG.DB_FILE);
      this.initSchema(this.instance);
    }
    return this.instance;
  }

  private static initSchema(db: DatabaseSync): void {
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;

      CREATE TABLE IF NOT EXISTS problems (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        original_statement TEXT,
        normalized_statement TEXT NOT NULL,
        explanation TEXT NOT NULL,
        input_format TEXT NOT NULL,
        output_format TEXT NOT NULL,
        constraints_json TEXT NOT NULL,
        examples_json TEXT NOT NULL,
        starter_code_json TEXT NOT NULL,
        reference_solutions_json TEXT NOT NULL,
        reference_solution_explanation TEXT,
        test_cases_json TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        topics_json TEXT NOT NULL,
        is_custom INTEGER NOT NULL DEFAULT 0,
        generated_from_title INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_progress (
        problem_id TEXT PRIMARY KEY,
        solved INTEGER DEFAULT 0,
        last_language TEXT,
        best_passed INTEGER DEFAULT 0,
        total_tests INTEGER DEFAULT 0,
        last_attempt_at TEXT,
        solved_at TEXT,
        best_time_seconds INTEGER,
        last_solve_seconds INTEGER
      );

      CREATE TABLE IF NOT EXISTS problem_unlocks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        problem_id TEXT NOT NULL,
        language TEXT NOT NULL,
        code_hash TEXT NOT NULL,
        unlocked_at TEXT NOT NULL,
        UNIQUE(problem_id, language, code_hash)
      );

      CREATE TABLE IF NOT EXISTS code_drafts (
        id TEXT PRIMARY KEY,
        problem_id TEXT NOT NULL,
        language TEXT NOT NULL,
        code TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_profile (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS problem_notes (
        problem_id TEXT PRIMARY KEY,
        content TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_problems_difficulty ON problems(difficulty);
      CREATE INDEX IF NOT EXISTS idx_problems_is_custom ON problems(is_custom);
      CREATE INDEX IF NOT EXISTS idx_problem_unlocks_lookup ON problem_unlocks(problem_id, language, code_hash);
    `);

    try {
      db.exec('ALTER TABLE problems ADD COLUMN generated_from_title INTEGER NOT NULL DEFAULT 0;');
    } catch {
      // Column already exists
    }

    try {
      db.exec('ALTER TABLE user_progress ADD COLUMN solved_at TEXT;');
    } catch {
      // Column already exists
    }

    try {
      db.exec('ALTER TABLE user_progress ADD COLUMN best_time_seconds INTEGER;');
    } catch {
      // Column already exists
    }

    try {
      db.exec('ALTER TABLE user_progress ADD COLUMN last_solve_seconds INTEGER;');
    } catch {
      // Column already exists
    }

    const countRow = db.prepare('SELECT COUNT(*) as count FROM problems').get() as { count: number } | undefined;
    if (!countRow || countRow.count === 0) {
      console.log('[Database] Empty problems table detected, auto-seeding full library...');
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { generateFullLibrary } = require('./data/libraryGenerator.js');
        const library: Problem[] = generateFullLibrary();
        for (const prob of library) {
          this.saveProblem(prob);
        }
        console.log(`[Database] Auto-seeded ${library.length} problems successfully.`);
      } catch (err) {
        import('./data/libraryGenerator.js')
          .then(({ generateFullLibrary }) => {
            const library = generateFullLibrary();
            for (const prob of library) {
              this.saveProblem(prob);
            }
            console.log(`[Database] Auto-seeded ${library.length} problems successfully.`);
          })
          .catch((e) => console.error('Failed to auto-seed:', e));
      }
    }
  }

  static saveProblem(p: Problem): void {
    const db = this.getDb();
    const now = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO problems (
        id, title, original_statement, normalized_statement, explanation,
        input_format, output_format, constraints_json, examples_json,
        starter_code_json, reference_solutions_json, reference_solution_explanation,
        test_cases_json, difficulty, topics_json, is_custom, generated_from_title, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        original_statement = excluded.original_statement,
        normalized_statement = excluded.normalized_statement,
        explanation = excluded.explanation,
        input_format = excluded.input_format,
        output_format = excluded.output_format,
        constraints_json = excluded.constraints_json,
        examples_json = excluded.examples_json,
        starter_code_json = excluded.starter_code_json,
        reference_solutions_json = excluded.reference_solutions_json,
        reference_solution_explanation = excluded.reference_solution_explanation,
        test_cases_json = excluded.test_cases_json,
        difficulty = excluded.difficulty,
        topics_json = excluded.topics_json,
        is_custom = excluded.is_custom,
        generated_from_title = excluded.generated_from_title,
        updated_at = excluded.updated_at
    `);
    stmt.run(
      p.id,
      p.title,
      p.originalStatement || '',
      p.normalizedStatement,
      p.explanation,
      p.inputFormat,
      p.outputFormat,
      JSON.stringify(p.constraints || []),
      JSON.stringify(p.examples || []),
      JSON.stringify(p.starterCodeByLanguage || {}),
      JSON.stringify(p.referenceSolutionsByLanguage || {}),
      p.referenceSolutionExplanation || '',
      JSON.stringify(p.testCases || []),
      p.difficulty || 'Medium',
      JSON.stringify(p.topics || []),
      p.isCustom ? 1 : 0,
      p.generatedFromTitle ? 1 : 0,
      p.createdAt || now,
      p.updatedAt || now
    );
  }

  static getRawProblem(id: string): Problem | null {
    const db = this.getDb();
    const stmt = db.prepare('SELECT * FROM problems WHERE id = ?');
    const row = stmt.get(id) as Record<string, any> | undefined;
    if (!row) return null;
    return this.mapRowToProblem(row);
  }

  static listCustomProblemsRaw(): Problem[] {
    const db = this.getDb();
    const rows = db.prepare('SELECT * FROM problems WHERE is_custom = 1 ORDER BY updated_at DESC').all() as Record<string, any>[];
    return rows.map((r) => this.mapRowToProblem(r));
  }

  static getPublicProblem(id: string): PublicProblem | null {
    const raw = this.getRawProblem(id);
    if (!raw) return null;
    return this.toPublicProblem(raw);
  }

  static listProblems(filter?: {
    search?: string;
    difficulty?: string;
    topic?: string;
    isCustom?: boolean;
  }): PublicProblem[] {
    const db = this.getDb();
    let query = 'SELECT * FROM problems WHERE 1=1';
    const params: any[] = [];
    if (filter?.isCustom !== undefined) {
      query += ' AND is_custom = ?';
      params.push(filter.isCustom ? 1 : 0);
    }
    if (filter?.difficulty && filter.difficulty !== 'All') {
      query += ' AND difficulty = ?';
      params.push(filter.difficulty);
    }
    query += ' ORDER BY is_custom DESC, id ASC';
    const stmt = db.prepare(query);
    const rows = stmt.all(...params) as Record<string, any>[];
    let problems = rows.map((r) => this.toPublicProblem(this.mapRowToProblem(r)));
    if (filter?.topic && filter.topic !== 'All') {
      const topicLower = filter.topic.toLowerCase();
      problems = problems.filter((p) => p.topics.some((t) => t.toLowerCase() === topicLower));
    }
    if (filter?.search && filter.search.trim()) {
      const searchLower = filter.search.toLowerCase().trim();
      problems = problems.filter(
        (p) =>
          p.title.toLowerCase().includes(searchLower) ||
          p.normalizedStatement.toLowerCase().includes(searchLower) ||
          p.topics.some((t) => t.toLowerCase().includes(searchLower))
      );
    }
    return problems;
  }

  static deleteProblem(id: string): boolean {
    const db = this.getDb();
    const stmt = db.prepare('DELETE FROM problems WHERE id = ?');
    const result = stmt.run(id);
    return (result.changes ?? 0) > 0;
  }

  static getProblemCount(): number {
    const db = this.getDb();
    const stmt = db.prepare('SELECT COUNT(*) as count FROM problems');
    const res = stmt.get() as { count: number } | undefined;
    return res ? res.count : 0;
  }

  static recordUnlock(problemId: string, language: string, codeHash: string): void {
    const db = this.getDb();
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO problem_unlocks (problem_id, language, code_hash, unlocked_at)
      VALUES (?, ?, ?, ?)
    `);
    stmt.run(problemId, language, codeHash, new Date().toISOString());
  }

  static isUnlocked(problemId: string, language: string, codeHash: string): boolean {
    const db = this.getDb();
    const stmt = db.prepare(`
      SELECT 1 FROM problem_unlocks
      WHERE problem_id = ? AND language = ? AND code_hash = ?
    `);
    const row = stmt.get(problemId, language, codeHash);
    return !!row;
  }

  static saveProgress(
    problemId: string,
    language: string,
    passed: number,
    total: number,
    solved: boolean
  ): void {
    const db = this.getDb();
    const now = new Date().toISOString();
    const existing = db
      .prepare('SELECT best_passed, solved, solved_at FROM user_progress WHERE problem_id = ?')
      .get(problemId) as { best_passed: number; solved: number; solved_at?: string } | undefined;

    const bestPassed = Math.max(passed, existing?.best_passed || 0);
    const isSolved = (existing?.solved || 0) === 1 || solved ? 1 : 0;
    const solvedAt = existing?.solved_at || (solved ? now : null);

    const stmt = db.prepare(`
      INSERT INTO user_progress (problem_id, solved, last_language, best_passed, total_tests, last_attempt_at, solved_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(problem_id) DO UPDATE SET
        solved = excluded.solved,
        last_language = excluded.last_language,
        best_passed = excluded.best_passed,
        total_tests = excluded.total_tests,
        last_attempt_at = excluded.last_attempt_at,
        solved_at = COALESCE(user_progress.solved_at, excluded.solved_at)
    `);
    stmt.run(problemId, isSolved, language, bestPassed, total, now, solvedAt);
  }

  static saveSolveTime(problemId: string, solveSeconds: number): UserProgress | null {
    const db = this.getDb();
    const existing = db
      .prepare('SELECT best_time_seconds FROM user_progress WHERE problem_id = ?')
      .get(problemId) as { best_time_seconds?: number | null } | undefined;

    const cleanSeconds = Math.max(0, Math.round(solveSeconds));
    const prevBest = existing?.best_time_seconds;
    const bestTime =
      typeof prevBest === 'number' && prevBest > 0
        ? Math.min(prevBest, cleanSeconds)
        : cleanSeconds;

    db.prepare(`
      UPDATE user_progress
      SET best_time_seconds = ?, last_solve_seconds = ?
      WHERE problem_id = ?
    `).run(bestTime, cleanSeconds, problemId);

    return this.getProgress(problemId);
  }

  static getProgress(problemId: string): UserProgress | null {
    const db = this.getDb();
    const stmt = db.prepare('SELECT * FROM user_progress WHERE problem_id = ?');
    const row = stmt.get(problemId) as Record<string, any> | undefined;
    if (!row) return null;
    return {
      problemId: row.problem_id,
      solved: row.solved === 1,
      lastLanguage: row.last_language,
      bestPassed: row.best_passed,
      totalTests: row.total_tests,
      lastAttemptAt: row.last_attempt_at,
      solvedAt: row.solved_at || undefined,
      bestTimeSeconds: typeof row.best_time_seconds === 'number' ? row.best_time_seconds : undefined,
      lastSolveSeconds: typeof row.last_solve_seconds === 'number' ? row.last_solve_seconds : undefined,
    };
  }

  static getAllProgress(): Record<string, UserProgress> {
    const db = this.getDb();
    const stmt = db.prepare('SELECT * FROM user_progress');
    const rows = stmt.all() as Record<string, any>[];
    const result: Record<string, UserProgress> = {};
    for (const row of rows) {
      result[row.problem_id] = {
        problemId: row.problem_id,
        solved: row.solved === 1,
        lastLanguage: row.last_language,
        bestPassed: row.best_passed,
        totalTests: row.total_tests,
        lastAttemptAt: row.last_attempt_at,
        solvedAt: row.solved_at || undefined,
        bestTimeSeconds: typeof row.best_time_seconds === 'number' ? row.best_time_seconds : undefined,
        lastSolveSeconds: typeof row.last_solve_seconds === 'number' ? row.last_solve_seconds : undefined,
      };
    }
    return result;
  }

  static resetProgress(): void {
    const db = this.getDb();
    db.exec('DELETE FROM user_progress; DELETE FROM problem_unlocks;');
  }

  static getProfileState<T>(key: string): T | null {
    const db = this.getDb();
    const row = db.prepare('SELECT value_json FROM user_profile WHERE key = ?').get(key) as
      | { value_json: string }
      | undefined;
    if (!row) return null;
    try {
      return JSON.parse(row.value_json) as T;
    } catch {
      return null;
    }
  }

  static setProfileState(key: string, value: unknown): void {
    const db = this.getDb();
    db.prepare(`
      INSERT INTO user_profile (key, value_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value_json = excluded.value_json,
        updated_at = excluded.updated_at
    `).run(key, JSON.stringify(value), new Date().toISOString());
  }

  static saveDraft(problemId: string, language: string, code: string): void {
    const db = this.getDb();
    const id = `${problemId}:${language}`;
    const stmt = db.prepare(`
      INSERT INTO code_drafts (id, problem_id, language, code, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        code = excluded.code,
        updated_at = excluded.updated_at
    `);
    stmt.run(id, problemId, language, code, new Date().toISOString());
  }

  static getDraft(problemId: string, language: string): string | null {
    const db = this.getDb();
    const id = `${problemId}:${language}`;
    const stmt = db.prepare('SELECT code FROM code_drafts WHERE id = ?');
    const row = stmt.get(id) as { code: string } | undefined;
    return row ? row.code : null;
  }

  static getNote(problemId: string): string {
    const db = this.getDb();
    const row = db
      .prepare('SELECT content FROM problem_notes WHERE problem_id = ?')
      .get(problemId) as { content: string } | undefined;
    return row ? row.content : '';
  }

  static getAllNotes(): Record<string, string> {
    const db = this.getDb();
    const rows = db.prepare('SELECT problem_id, content FROM problem_notes').all() as {
      problem_id: string;
      content: string;
    }[];
    const map: Record<string, string> = {};
    for (const r of rows) {
      if (r.content && r.content.trim()) {
        map[r.problem_id] = r.content;
      }
    }
    return map;
  }

  static saveNote(problemId: string, content: string): void {
    const db = this.getDb();
    if (!content.trim()) {
      db.prepare('DELETE FROM problem_notes WHERE problem_id = ?').run(problemId);
      return;
    }
    db.prepare(`
      INSERT INTO problem_notes (problem_id, content, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(problem_id) DO UPDATE SET
        content = excluded.content,
        updated_at = excluded.updated_at
    `).run(problemId, content, new Date().toISOString());
  }

  static mapRowToProblem(row: Record<string, any>): Problem {
    return {
      id: row.id,
      title: row.title,
      originalStatement: row.original_statement,
      normalizedStatement: row.normalized_statement,
      explanation: row.explanation,
      inputFormat: row.input_format,
      outputFormat: row.output_format,
      constraints: JSON.parse(row.constraints_json || '[]'),
      examples: JSON.parse(row.examples_json || '[]'),
      starterCodeByLanguage: JSON.parse(row.starter_code_json || '{}'),
      referenceSolutionsByLanguage: JSON.parse(row.reference_solutions_json || '{}'),
      referenceSolutionExplanation: row.reference_solution_explanation,
      testCases: JSON.parse(row.test_cases_json || '[]'),
      difficulty: row.difficulty,
      topics: JSON.parse(row.topics_json || '[]'),
      isCustom: row.is_custom === 1,
      generatedFromTitle: row.generated_from_title === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  static toPublicProblem(p: Problem): PublicProblem {
    const publicTests = (p.testCases || []).map((tc, idx) => ({
      id: tc.id,
      testNumber: idx + 1,
      isHidden: tc.isHidden,
      input: tc.isHidden ? undefined : tc.input,
      expectedOutput: tc.isHidden ? undefined : tc.expectedOutput,
      category: tc.category,
    }));
    const { referenceSolutionsByLanguage, testCases, ...rest } = p;
    return {
      ...rest,
      testCases: publicTests,
      hasReferenceSolution: !!(
        referenceSolutionsByLanguage?.python ||
        referenceSolutionsByLanguage?.java ||
        referenceSolutionsByLanguage?.cpp ||
        referenceSolutionsByLanguage?.c
      ),
    };
  }
}
