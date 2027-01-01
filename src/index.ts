import {
  getAgentByName,
  type AgentNamespace,
  type Connection,
  type ConnectionContext,
} from "agents";
import { McpAgent } from "agents/mcp";
import { registerAllTools } from "./tools/index.js";
import { getAuthTokenFromHeader } from "./tools/utils.js";
import {
  OAUTH_SERVER_METADATA_URL,
  getAuthenticateHeader,
  getProtectedResourceMetadata,
} from "./constants/oauth.js";
import { SERVER_VERSION } from "./constants/version.js";
import { JustCallMcpServer } from "./server.js";
import { SERVER_CARD_PATH, serveServerCard } from "./server-card.js";

// Cloudflare Workers types
interface Env {
  MCP_OBJECT: AgentNamespace<JustCallMCP>;
}

interface ExecutionContext {
  waitUntil(promise: Promise<any>): void;
  passThroughOnException(): void;
}

/** Kept on an SSE session's connection, so it is dropped when the connection closes. */
type SseConnectionState = {
  authorization?: string;
};

export class JustCallMCP extends McpAgent {
  server = new JustCallMcpServer(
    {
      name: "JustCall MCP",
      version: SERVER_VERSION,
    },
    () => this.getSseRequestInfo(),
  );

  async init() {
    registerAllTools(this.server);
  }

  async onConnect(connection: Connection, context: ConnectionContext) {
    await super.onConnect(connection, context);
    // A second connection to a session is rejected, so only the first one sets its credentials
    if (
      this.getTransportType() === "sse" &&
      Array.from(this.getConnections()).length === 1
    ) {
      connection.setState({
        authorization: context.request.headers.get("authorization") ?? undefined,
      } satisfies SseConnectionState);
    }
  }

  /**
   * Whether an Authorization header holds the token that opened this SSE session
   */
  async isSseSessionOwner(authHeader: string | null): Promise<boolean> {
    const token = getAuthTokenFromHeader(authHeader);
    const sessionToken = getAuthTokenFromHeader(
      this.getSseRequestInfo()?.headers.authorization,
    );
    return token !== undefined && token === sessionToken;
  }

  private getSseRequestInfo() {
    if (this.getTransportType() !== "sse") {
      return undefined;
    }
    const [connection] = this.getConnections<SseConnectionState>();
    return { headers: { authorization: connection?.state?.authorization } };
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    if (url.pathname === "/sse" || url.pathname === "/sse/message") {
      try {
        checkOAuthToken(request);
      } catch (error) {
        console.error(error);
        return unauthorized("/sse");
      }
      if (!(await canUseSseSession(request, env))) {
        return new Response(
          "Session not found, or opened with other credentials. Reconnect to start a new session.",
          { status: 403 },
        );
      }
      return JustCallMCP.serveSSE("/sse").fetch(request, env, ctx);
    }

    if (url.pathname === "/mcp") {
      try {
        checkOAuthToken(request);
        return JustCallMCP.serve("/mcp").fetch(request, env, ctx);
      } catch (error) {
        console.error(error);
        return unauthorized("/mcp");
      }
    }

    if (url.pathname === SERVER_CARD_PATH) {
      return serveServerCard(request);
    }

    // Health check endpoint
    if (url.pathname === "/health") {
      return new Response("OK", { status: 200 });
    }

    // OAuth authorization server metadata
    if (url.pathname === "/.well-known/oauth-authorization-server") {
      return fetchOAuthServerMetadata();
    }

    // OAuth protected resource metadata
    const resourceMetadata = getProtectedResourceMetadata(url.pathname);
    if (resourceMetadata) {
      return Response.json(resourceMetadata);
    }

    // OpenAI Apps challenge endpoint
    if (url.pathname === "/.well-known/openai-apps-challenge") {
      return new Response("QxcqWz55XnIDtWskb6Kiz_Vc_4136AGZPDrZHZJURKE", {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    }

    return new Response("Not found", { status: 404 });
  },
};

/**
 * Return the authorization server metadata that the Developer API publishes
 */
async function fetchOAuthServerMetadata(): Promise<Response> {
  try {
    const response = await fetch(OAUTH_SERVER_METADATA_URL, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new Error(`Developer API returned ${response.status}`);
    }
    return Response.json(await response.json());
  } catch (error) {
    console.error("Failed to load OAuth server metadata", error);
    return new Response("OAuth server metadata is unavailable", {
      status: 502,
    });
  }
}

/**
 * 401 that tells the client where to find the metadata of the endpoint it called
 */
function unauthorized(resourcePath: "/mcp" | "/sse"): Response {
  return new Response("Unauthorized", {
    status: 401,
    headers: { "WWW-Authenticate": getAuthenticateHeader(resourcePath) },
  });
}

/**
 * Check that an SSE message comes from the caller who opened its session. Tools run with the
 * session's credentials, so knowing the session ID must not be enough to call them.
 */
async function canUseSseSession(request: Request, env: Env): Promise<boolean> {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("sessionId");
  if (url.pathname !== "/sse/message" || !sessionId) {
    return true;
  }
  const agent = await getAgentByName(env.MCP_OBJECT, `sse:${sessionId}`);
  return agent.isSseSessionOwner(request.headers.get("authorization"));
}

/**
 * Check the OAuth token from the request
 */
function checkOAuthToken(request: Request) {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader) {
    throw new Error("Authorization header is required");
  }
  if (!getAuthTokenFromHeader(authHeader)) {
    throw new Error("Invalid authorization header");
  }
}
