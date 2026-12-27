import { spawn, type SpawnOptions } from 'node:child_process';
import { Logger } from '../logger.js';

export interface ExecSubprocessResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

/**
 * Executes a Node or system process with stdout isolation and strict timeout guard.
 * Prevents any child process output from leaking into stdout and breaking MCP stdio transport.
 */
export async function runSubprocessSafe(
  command: string,
  args: string[],
  options: SpawnOptions = {},
  timeoutMs = 120000
): Promise<ExecSubprocessResult> {
  return new Promise((resolve) => {
    let stdoutBuffer = '';
    let stderrBuffer = '';
    let timedOut = false;

    Logger.debug(`Executing subprocess: ${command} ${args.join(' ')}`);

    const child = spawn(command, args, {
      ...options,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let timeoutTimer: NodeJS.Timeout | null = null;
    if (timeoutMs > 0) {
      timeoutTimer = setTimeout(() => {
        timedOut = true;
        Logger.warn(`Subprocess execution timed out after ${timeoutMs}ms, killing PID: ${child.pid}`);
        child.kill('SIGTERM');
        setTimeout(() => {
          if (!child.killed) child.kill('SIGKILL');
        }, 3000);
      }, timeoutMs);
    }

    child.stdout?.on('data', (chunk: Buffer | string) => {
      const text = chunk.toString();
      stdoutBuffer += text;
      Logger.debug(`[Subprocess STDOUT] ${text.trim()}`);
    });

    child.stderr?.on('data', (chunk: Buffer | string) => {
      const text = chunk.toString();
      stderrBuffer += text;
      Logger.debug(`[Subprocess STDERR] ${text.trim()}`);
    });

    child.on('error', (err: Error) => {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      Logger.error(`Subprocess spawn error: ${err.message}`, err);
      resolve({
        code: 1,
        stdout: stdoutBuffer,
        stderr: stderrBuffer + `\n${err.message}`,
        timedOut: false
      });
    });

    child.on('close', (code: number | null) => {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      resolve({
        code,
        stdout: stdoutBuffer,
        stderr: stderrBuffer,
        timedOut
      });
    });
  });
}
