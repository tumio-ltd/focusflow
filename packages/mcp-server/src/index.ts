import process from 'node:process';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { Logger } from './logger.js';
import { createFocusFlowMcpServer } from './server.js';

// 1. Install Stdio Guardrail at the absolute entrypoint
Logger.installStdioGuardrail();

export async function startServer() {
  Logger.info('Starting FocusFlow Dedicated MCP Server...');

  const server = createFocusFlowMcpServer();
  const transport = new StdioServerTransport();

  await server.connect(transport);
  Logger.info('FocusFlow MCP Server connected via stdio transport. Listening for JSON-RPC 2.0 messages.');
}

// Start if executed directly
startServer().catch((err: Error) => {
  Logger.error('Fatal error during MCP server startup:', err);
  process.exit(1);
});
