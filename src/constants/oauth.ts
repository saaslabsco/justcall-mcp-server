const apiOrigin = "https://api.justcall.io";
const oauthPath = "/v2.1/oauth";

/** Issuer of the OAuth server that signs users in. The Developer API runs it. */
const OAUTH_ISSUER = `${apiOrigin}${oauthPath}`;

/** Where the Developer API publishes its authorization server metadata (RFC 8414). */
export const OAUTH_SERVER_METADATA_URL = `${apiOrigin}/.well-known/oauth-authorization-server${oauthPath}`;

const MCP_ORIGIN = "https://mcp.justcall.host";

const PROTECTED_RESOURCE_PATH = "/.well-known/oauth-protected-resource";

/**
 * Resource path described by each protected resource metadata path (RFC 9728). Clients reject
 * metadata whose resource is not a prefix of the URL they connect to, so each endpoint has its own.
 */
const PROTECTED_RESOURCES = new Map([
  [PROTECTED_RESOURCE_PATH, "/"],
  [`${PROTECTED_RESOURCE_PATH}/mcp`, "/mcp"],
  [`${PROTECTED_RESOURCE_PATH}/sse`, "/sse"],
]);

/**
 * Protected resource metadata served at a URL path, or undefined when the path has none.
 */
export function getProtectedResourceMetadata(pathname: string) {
  const resourcePath = PROTECTED_RESOURCES.get(pathname);
  if (!resourcePath) {
    return undefined;
  }
  return {
    resource: `${MCP_ORIGIN}${resourcePath}`,
    authorization_servers: [OAUTH_ISSUER],
    scopes_supported: ["openid"],
    bearer_methods_supported: ["header"],
    resource_name: "JustCall MCP Server",
    resource_documentation: "https://developer.justcall.io/docs/mcp",
  };
}

/**
 * `WWW-Authenticate` value for a 401 from an endpoint, pointing to that endpoint's metadata.
 */
export function getAuthenticateHeader(resourcePath: "/mcp" | "/sse"): string {
  return `Bearer resource_metadata="${MCP_ORIGIN}${PROTECTED_RESOURCE_PATH}${resourcePath}"`;
}
