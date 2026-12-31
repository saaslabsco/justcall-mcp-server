import { McpAgent } from "agents/mcp";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAllTools } from "./tools/index.js";

import dotenv from "dotenv";
import {
  OAUTH_SERVER_METADATA_URL,
  getProtectedResourceMetadata,
} from "./constants/oauth.js";
import { SERVER_VERSION } from "./constants/version.js";

// Cloudflare Workers types
interface Env {
  JUSTCALL_API_KEY: string;
  JUSTCALL_API_SECRET: string;
}

interface ExecutionContext {
  waitUntil(promise: Promise<any>): void;
  passThroughOnException(): void;
}
dotenv.config();

export class JustCallMCP extends McpAgent {
  server = new McpServer({
    name: "JustCall MCP",
    version: SERVER_VERSION,
  });

  async init() {
    registerAllTools(this.server);
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    if (url.pathname === "/sse" || url.pathname === "/sse/message") {
      try {
        checkOAuthToken(request);
        return JustCallMCP.serveSSE("/sse").fetch(request, env, ctx);
      } catch (error) {
        console.error(error);
        return new Response("Unauthorized", { status: 401 });
      }
    }

    if (url.pathname === "/mcp") {
      try {
        checkOAuthToken(request);
        return JustCallMCP.serve("/mcp").fetch(request, env, ctx);
      } catch (error) {
        console.error(error);
        return new Response("Unauthorized", { status: 401 });
      }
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
 * Check the OAuth token from the request
 */
function checkOAuthToken(request: Request) {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader) {
    throw new Error("Authorization header is required");
  }
  const token = authHeader.replace("Bearer ", "");
  if (!token) {
    throw new Error("Invalid authorization header");
  }
}
