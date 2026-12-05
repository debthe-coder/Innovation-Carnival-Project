import crypto from 'crypto';
import { CONFIG } from '../config.js';
import { Language } from '../types/index.js';

export class SolutionVault {
  static computeCodeHash(code: string): string {
    return crypto.createHash('sha256').update(code.trim()).digest('hex');
  }

  static generateUnlockToken(problemId: string, language: Language, codeHash: string): string {
    const payload = {
      problemId,
      language,
      codeHash,
      timestamp: Date.now(),
    };
    const payloadBase64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = crypto
      .createHmac('sha256', CONFIG.JWT_SECRET)
      .update(payloadBase64)
      .digest('base64url');
    return `${payloadBase64}.${signature}`;
  }

  static verifyUnlockToken(
    token: string,
    problemId: string,
    language: Language | string,
    currentCodeHash: string
  ): boolean {
    if (!token || typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [payloadBase64, providedSignature] = parts;
    const expectedSignature = crypto
      .createHmac('sha256', CONFIG.JWT_SECRET)
      .update(payloadBase64)
      .digest('base64url');
    if (providedSignature !== expectedSignature) {
      return false;
    }
    try {
      const payloadJson = Buffer.from(payloadBase64, 'base64url').toString('utf-8');
      const payload = JSON.parse(payloadJson);
      if (payload.problemId !== problemId) return false;
      if (payload.language !== language) return false;
      if (payload.codeHash !== currentCodeHash) return false;
      const maxAgeMs = 7 * 24 * 60 * 60 * 1000;
      if (Date.now() - payload.timestamp > maxAgeMs) return false;
      return true;
    } catch {
      return false;
    }
  }
}
