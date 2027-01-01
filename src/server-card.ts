import { SUPPORTED_PROTOCOL_VERSIONS } from "@modelcontextprotocol/sdk/types.js";

import * as serverJson from "../server.json";
import { SERVER_VERSION } from "./constants/version.js";

export const SERVER_CARD_PATH = "/mcp/server-card";

const { name, title, description, websiteUrl, icons, repository, remotes } =
  serverJson.default;

/** MCP server card, built from the registry entry so that the two always agree. */
const SERVER_CARD = JSON.stringify(
  {
    $schema:
      "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
    name,
    title,
    description,
    version: SERVER_VERSION,
    websiteUrl,
    icons,
    repository,
    remotes: remotes
      .filter(({ type }) => type === "streamable-http")
      .map(({ type, url, headers }) => ({
        type,
        url,
        supportedProtocolVersions: SUPPORTED_PROTOCOL_VERSIONS,
        headers,
      })),
  },
  null,
  2,
);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET",
  "Access-Control-Allow-Headers": "Content-Type, If-None-Match",
  "Access-Control-Expose-Headers": "ETag",
};

/**
 * Serve the server card. It holds only public details, so it needs no token.
 */
export async function serveServerCard(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", {
      status: 405,
      headers: { ...CORS_HEADERS, Allow: "GET, HEAD, OPTIONS" },
    });
  }

  const etag = await getEtag(SERVER_CARD);
  const headers = {
    ...CORS_HEADERS,
    "Cache-Control": "public, max-age=3600",
    ETag: etag,
  };
  if (matchesEtag(request.headers.get("If-None-Match"), etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(request.method === "HEAD" ? null : SERVER_CARD, {
    headers: { ...headers, "Content-Type": "application/mcp-server-card+json" },
  });
}

async function getEtag(body: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(body),
  );
  const hex = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `"${hex.slice(0, 32)}"`;
}

/**
 * Whether an If-None-Match header lists the ETag. Proxies that compress a response mark its ETag
 * as weak, so the `W/` prefix is ignored.
 */
function matchesEtag(ifNoneMatch: string | null, etag: string): boolean {
  return (ifNoneMatch ?? "")
    .split(",")
    .map((value) => value.trim().replace(/^W\//, ""))
    .some((value) => value === "*" || value === etag);
}
