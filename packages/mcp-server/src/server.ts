import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { ProjectStore } from './state/projectStore.js';
import { TOOLS_LIST, dispatchToolCall } from './tools/index.js';
import { Logger } from './logger.js';

export function createFocusFlowMcpServer(customProjectStore?: ProjectStore): Server {
  const store = customProjectStore || new ProjectStore();

  const server = new Server(
    {
      name: 'focusflow',
      version: '2.0.0'
    },
    {
      capabilities: {
        tools: {}
      }
    }
  );

  // Register tools list handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    Logger.debug('Handling ListToolsRequest');
    return {
      tools: TOOLS_LIST
    };
  });

  // Register tool call handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: toolArgs } = request.params;
    Logger.info(`Handling CallTool: ${name}`, toolArgs);

    try {
      const result = await dispatchToolCall(store, name, toolArgs || {});
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2)
          }
        ]
      };
    } catch (err: any) {
      Logger.error(`Tool execution error in ${name}:`, err);
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                error: true,
                tool: name,
                message: err?.message || String(err)
              },
              null,
              2
            )
          }
        ]
      };
    }
  });

  return server;
}
