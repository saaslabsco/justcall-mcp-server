import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type {
  Implementation,
  RequestInfo,
} from "@modelcontextprotocol/sdk/types.js";

/**
 * MCP server that gives tools the session's request headers when the transport does not.
 *
 * Streamable HTTP attaches each request's headers to its message. The SSE transport passes on
 * only the message body, so its tools need the headers the session was opened with.
 */
export class JustCallMcpServer extends McpServer {
  constructor(
    serverInfo: Implementation,
    private readonly getSessionRequestInfo: () => RequestInfo | undefined,
  ) {
    super(serverInfo);
  }

  async connect(transport: Transport): Promise<void> {
    await super.connect(transport);

    const handleMessage = transport.onmessage;
    transport.onmessage = (message, extra) =>
      handleMessage?.(message, {
        ...extra,
        requestInfo: extra?.requestInfo ?? this.getSessionRequestInfo(),
      });
  }
}
