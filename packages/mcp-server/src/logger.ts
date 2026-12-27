import process from 'node:process';

/**
 * FocusFlow MCP Logger - Zero-Pollution Stdio Architecture
 * All logs MUST be directed to process.stderr to prevent JSON-RPC transport stream corruption.
 */

export class Logger {
  private static isIntercepted = false;

  static info(message: string, ...meta: unknown[]) {
    const metaStr = meta.length ? ` ${JSON.stringify(meta)}` : '';
    process.stderr.write(`[INFO] ${new Date().toISOString()} [focusflow-mcp] ${message}${metaStr}\n`);
  }

  static warn(message: string, ...meta: unknown[]) {
    const metaStr = meta.length ? ` ${JSON.stringify(meta)}` : '';
    process.stderr.write(`[WARN] ${new Date().toISOString()} [focusflow-mcp] ${message}${metaStr}\n`);
  }

  static error(message: string, err?: unknown) {
    const errStr = err instanceof Error ? (err.stack || err.message) : String(err ?? '');
    process.stderr.write(`[ERROR] ${new Date().toISOString()} [focusflow-mcp] ${message} ${errStr}\n`);
  }

  static debug(message: string, ...meta: unknown[]) {
    if (process.env.DEBUG === 'true' || process.env.FOCUSFLOW_DEBUG === '1') {
      const metaStr = meta.length ? ` ${JSON.stringify(meta)}` : '';
      process.stderr.write(`[DEBUG] ${new Date().toISOString()} [focusflow-mcp] ${message}${metaStr}\n`);
    }
  }

  /**
   * Installs safety interception on standard console methods to protect stdout stream.
   */
  static installStdioGuardrail() {
    if (this.isIntercepted) return;
    this.isIntercepted = true;

    // Redirect global console outputs to stderr
    console.log = (...args: unknown[]) => {
      this.info(args.map(String).join(' '));
    };
    console.info = (...args: unknown[]) => {
      this.info(args.map(String).join(' '));
    };
    console.debug = (...args: unknown[]) => {
      this.debug(args.map(String).join(' '));
    };
    console.warn = (...args: unknown[]) => {
      this.warn(args.map(String).join(' '));
    };

    // Global uncaught exception protection
    process.on('uncaughtException', (err: Error) => {
      this.error('Uncaught Exception trapped by Stdio Guardrail:', err);
    });

    process.on('unhandledRejection', (reason: unknown) => {
      this.error('Unhandled Promise Rejection trapped by Stdio Guardrail:', reason);
    });
  }
}
