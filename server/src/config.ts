import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

const projectRoot = fs.existsSync(path.resolve(process.cwd(), 'server'))
  ? process.cwd()
  : path.resolve(process.cwd(), '..');

const defaultDataDir = path.resolve(projectRoot, 'data');
const defaultDbFile = path.resolve(defaultDataDir, 'codeandcase.db');

const serverDbFile = path.resolve(projectRoot, 'server', 'data', 'codeandcase.db');
if (fs.existsSync(serverDbFile) && !fs.existsSync(defaultDbFile)) {
  if (!fs.existsSync(defaultDataDir)) {
    fs.mkdirSync(defaultDataDir, { recursive: true });
  }
  fs.copyFileSync(serverDbFile, defaultDbFile);
}

export const CONFIG = {
  PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : 3001,
  DATA_DIR: process.env.DATA_DIR || defaultDataDir,
  DB_FILE: process.env.DB_FILE || defaultDbFile,
  JWT_SECRET: process.env.JWT_SECRET || 'code-and-case-vault-secret-key-2026',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
  EXECUTION_TIMEOUT_MS: 5000,
  MAX_BUFFER_BYTES: 1024 * 1024 * 2,
  JAVA_HOME: process.env.JAVA_HOME || '/Library/Java/JavaVirtualMachines/jdk-26.jdk/Contents/Home',
};
