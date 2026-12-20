import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { getDb } from "@/db";
import { principalFromBearer } from "@/modules/core/tokens";
import { buildMcpServer } from "@/mcp/server";

/**
 * Remote MCP endpoint (Streamable HTTP, stateless): POST https://<app>/api/mcp
 * Auth: Authorization: Bearer <life-os API token>. Each token belongs to one actor
 * (you, Claude, Grok...) and its scopes decide which tools are exposed.
 */
export const maxDuration = 60;

async function handle(req: Request): Promise<Response> {
  const db = await getDb();
  const principal = await principalFromBearer(db, req.headers.get("authorization"));
  if (!principal) {
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json", "www-authenticate": 'Bearer realm="life-os"' },
    });
  }
  const server = buildMcpServer(db, principal);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless: every request is self-contained (serverless-friendly)
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    // stateless: release the per-request server once the response is produced
    void server.close().catch(() => {});
  }
}

export { handle as GET, handle as POST, handle as DELETE };
