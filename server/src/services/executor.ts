import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';
import { CONFIG } from '../config.js';
import { ExecutionResult, Language } from '../types/index.js';

export class CodeExecutor {
  static getJavaBin(binary: string): string {
    const javaHome = CONFIG.JAVA_HOME;
    const candidates = [
      path.join(javaHome, 'bin', binary),
      `/Library/Java/JavaVirtualMachines/jdk-26.jdk/Contents/Home/bin/${binary}`,
      `/usr/bin/${binary}`,
      binary,
    ];
    return candidates[0];
  }

  static async execute(
    language: Language,
    code: string,
    stdinInput = '',
    timeoutMs = CONFIG.EXECUTION_TIMEOUT_MS
  ): Promise<ExecutionResult> {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codecase-'));
    const startTime = Date.now();
    try {
      switch (language) {
        case 'python':
          return await this.executePython(tempDir, code, stdinInput, timeoutMs, startTime);
        case 'c':
          return await this.executeC(tempDir, code, stdinInput, timeoutMs, startTime);
        case 'cpp':
          return await this.executeCpp(tempDir, code, stdinInput, timeoutMs, startTime);
        case 'java':
          return await this.executeJava(tempDir, code, stdinInput, timeoutMs, startTime);
        default:
          throw new Error(`Unsupported language: ${language}`);
      }
    } finally {
      try {
        await fs.rm(tempDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  private static async executePython(
    dir: string,
    code: string,
    input: string,
    timeoutMs: number,
    startTime: number
  ): Promise<ExecutionResult> {
    const filePath = path.join(dir, 'solution.py');
    await fs.writeFile(filePath, code, 'utf-8');
    return this.runProcess('python3', [filePath], dir, input, timeoutMs, startTime, 'python');
  }

  private static async executeC(
    dir: string,
    code: string,
    input: string,
    timeoutMs: number,
    startTime: number
  ): Promise<ExecutionResult> {
    const srcPath = path.join(dir, 'solution.c');
    const binPath = path.join(dir, 'solution');
    await fs.writeFile(srcPath, code, 'utf-8');
    const compileResult = await this.runProcess(
      'clang',
      ['-O2', '-Wall', '-o', binPath, srcPath, '-lm'],
      dir,
      '',
      timeoutMs,
      startTime,
      'c',
      true
    );
    if (compileResult.exitCode !== 0) {
      return {
        stdout: '',
        stderr: compileResult.stderr,
        exitCode: compileResult.exitCode,
        executionTimeMs: Date.now() - startTime,
        timedOut: false,
        compilationError: compileResult.stderr || 'Compilation failed',
        line: this.parseLineNumber(compileResult.stderr, 'c'),
      };
    }
    return this.runProcess(binPath, [], dir, input, timeoutMs, startTime, 'c');
  }

  private static async executeCpp(
    dir: string,
    code: string,
    input: string,
    timeoutMs: number,
    startTime: number
  ): Promise<ExecutionResult> {
    const srcPath = path.join(dir, 'solution.cpp');
    const binPath = path.join(dir, 'solution');
    await fs.writeFile(srcPath, code, 'utf-8');
    const compileResult = await this.runProcess(
      'clang++',
      ['-O2', '-std=c++17', '-Wall', '-o', binPath, srcPath, '-lm'],
      dir,
      '',
      timeoutMs,
      startTime,
      'cpp',
      true
    );
    if (compileResult.exitCode !== 0) {
      return {
        stdout: '',
        stderr: compileResult.stderr,
        exitCode: compileResult.exitCode,
        executionTimeMs: Date.now() - startTime,
        timedOut: false,
        compilationError: compileResult.stderr || 'Compilation failed',
        line: this.parseLineNumber(compileResult.stderr, 'cpp'),
      };
    }
    return this.runProcess(binPath, [], dir, input, timeoutMs, startTime, 'cpp');
  }

  private static async executeJava(
    dir: string,
    code: string,
    input: string,
    timeoutMs: number,
    startTime: number
  ): Promise<ExecutionResult> {
    let className = 'Main';
    const classMatch = code.match(/public\s+class\s+([A-Za-z0-9_]+)/);
    if (classMatch && classMatch[1]) {
      className = classMatch[1];
    }
    const srcPath = path.join(dir, `${className}.java`);
    await fs.writeFile(srcPath, code, 'utf-8');
    const javacBin = this.getJavaBin('javac');
    const javaBin = this.getJavaBin('java');
    const compileResult = await this.runProcess(
      javacBin,
      [srcPath],
      dir,
      '',
      timeoutMs,
      startTime,
      'java',
      true
    );
    if (compileResult.exitCode !== 0) {
      return {
        stdout: '',
        stderr: compileResult.stderr,
        exitCode: compileResult.exitCode,
        executionTimeMs: Date.now() - startTime,
        timedOut: false,
        compilationError: compileResult.stderr || 'Java compilation failed',
        line: this.parseLineNumber(compileResult.stderr, 'java'),
      };
    }
    return this.runProcess(
      javaBin,
      ['-Xmx256m', '-cp', dir, className],
      dir,
      input,
      timeoutMs,
      startTime,
      'java'
    );
  }

  private static runProcess(
    cmd: string,
    args: string[],
    cwd: string,
    input: string,
    timeoutMs: number,
    startTime: number,
    lang: Language,
    isCompiling = false
  ): Promise<ExecutionResult> {
    return new Promise((resolve) => {
      let stdout = '';
      let stderr = '';
      let timedOut = false;
      const measureMemory = !isCompiling && process.platform === 'darwin';
      const spawnCmd = measureMemory ? '/usr/bin/time' : cmd;
      const spawnArgs = measureMemory ? ['-l', cmd, ...args] : args;

      const proc = spawn(spawnCmd, spawnArgs, {
        cwd,
        detached: true,
        env: {
          ...process.env,
          PATH: `/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin:${CONFIG.JAVA_HOME}/bin:${process.env.PATH || ''}`,
          JAVA_HOME: CONFIG.JAVA_HOME,
          PYTHONUNBUFFERED: '1',
        },
      });

      const timer = setTimeout(() => {
        timedOut = true;
        try {
          if (proc.pid) {
            process.kill(-proc.pid, 'SIGKILL');
          } else {
            proc.kill('SIGKILL');
          }
        } catch {
          try {
            proc.kill('SIGKILL');
          } catch {
            // ignore
          }
        }
      }, timeoutMs);

      if (input && !isCompiling) {
        try {
          proc.stdin.write(input);
          proc.stdin.end();
        } catch {
          // ignore
        }
      } else {
        try {
          proc.stdin.end();
        } catch {
          // ignore
        }
      }

      proc.stdout?.on('data', (data) => {
        if (stdout.length < CONFIG.MAX_BUFFER_BYTES) {
          stdout += data.toString('utf-8');
        }
      });

      proc.stderr?.on('data', (data) => {
        if (stderr.length < CONFIG.MAX_BUFFER_BYTES) {
          stderr += data.toString('utf-8');
        }
      });

      proc.on('error', (err) => {
        clearTimeout(timer);
        resolve({
          stdout,
          stderr: stderr || err.message,
          exitCode: 1,
          executionTimeMs: Date.now() - startTime,
          timedOut: false,
          runtimeError: err.message,
        });
      });

      proc.on('close', (code) => {
        clearTimeout(timer);
        const executionTimeMs = Date.now() - startTime;
        let memoryKb: number | undefined = undefined;
        let cleanStderr = stderr;

        if (measureMemory && stderr) {
          const timeBlockMatch = stderr.match(/\n?\s*[\d.]+\s+real\s+[\d.]+\s+user\s+[\d.]+\s+sys[\s\S]*$/);
          if (timeBlockMatch) {
            const timeBlock = timeBlockMatch[0];
            const peakMatch =
              timeBlock.match(/(\d+)\s+peak memory footprint/) ||
              timeBlock.match(/(\d+)\s+maximum resident set size/);
            if (peakMatch && peakMatch[1]) {
              memoryKb = Math.max(1, Math.round(parseInt(peakMatch[1], 10) / 1024));
            }
            cleanStderr = stderr.slice(0, timeBlockMatch.index).trimEnd();
          }
        }

        if (timedOut) {
          resolve({
            stdout,
            stderr: 'Time Limit Exceeded (execution exceeded allowed runtime)',
            exitCode: 124,
            executionTimeMs: timeoutMs,
            memoryKb,
            timedOut: true,
          });
          return;
        }

        const line = this.parseLineNumber(cleanStderr, lang);
        const runtimeError =
          code !== 0 && !isCompiling ? cleanStderr || `Process exited with code ${code}` : undefined;

        resolve({
          stdout,
          stderr: cleanStderr,
          exitCode: code ?? 0,
          executionTimeMs,
          memoryKb,
          timedOut: false,
          runtimeError,
          line,
        });
      });
    });
  }

  static parseLineNumber(stderr: string, lang: Language): number | undefined {
    if (!stderr) return undefined;
    if (lang === 'python') {
      const match = stderr.match(/File\s+"[^"]+",\s+line\s+(\d+)/);
      if (match && match[1]) return parseInt(match[1], 10);
    } else if (lang === 'c' || lang === 'cpp') {
      const match = stderr.match(/:(\d+):(\d+):\s+(?:error|warning):/);
      if (match && match[1]) return parseInt(match[1], 10);
    } else if (lang === 'java') {
      const match = stderr.match(/\.java:(\d+):\s+error:/);
      if (match && match[1]) return parseInt(match[1], 10);
      const rtMatch = stderr.match(/\.java:(\d+)\)/);
      if (rtMatch && rtMatch[1]) return parseInt(rtMatch[1], 10);
    }
    return undefined;
  }

  static normalizeOutput(output: string): string {
    return output
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .map((line) => line.trimEnd())
      .join('\n')
      .trim();
  }
}
