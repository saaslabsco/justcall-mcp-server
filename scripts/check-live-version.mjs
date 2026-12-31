// Fails unless the live server reports the package.json version. Retries while a deploy spreads.
import { readFileSync } from "node:fs";

const MCP_URL = "https://mcp.justcall.host/mcp";
const ATTEMPTS = 10;
const RETRY_DELAY_MS = 5_000;

const { version } = JSON.parse(readFileSync("package.json", "utf8"));

async function getLiveVersion() {
  const response = await fetch(MCP_URL, {
    method: "POST",
    headers: {
      // The server only checks that a token is present, and initialize does not call the API
      Authorization: "Bearer version-check",
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "version-check", version },
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = await response.text();
  const data = body.match(/^data: (.*)$/m)?.[1];
  if (!response.ok || !data) {
    throw new Error(`Unexpected response ${response.status}: ${body}`);
  }
  return JSON.parse(data).result.serverInfo.version;
}

for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
  let result;
  try {
    result = await getLiveVersion();
  } catch (error) {
    result = error.message;
  }
  if (result === version) {
    console.log(`Live server reports ${version}`);
    process.exit(0);
  }
  console.log(`Attempt ${attempt}: expected ${version}, got ${result}`);
  if (attempt < ATTEMPTS) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  }
}
process.exit(1);
