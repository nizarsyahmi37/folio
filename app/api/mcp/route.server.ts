import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { siteOrigin } from "@/lib/markdown/llms";
import { createDocsMcpServer } from "@/lib/mcp/docs-server";
import { siteConfig } from "@/lib/site-config";

/**
 * The docs as an MCP server (Streamable HTTP), at `/api/mcp`. Stateless:
 * every request gets its own server, so it runs anywhere, serverless too.
 */
async function handle(request: Request): Promise<Response> {
  const server = createDocsMcpServer({ name: siteConfig.name, baseUrl: siteOrigin(siteConfig.url) });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}

export { handle as DELETE, handle as GET, handle as POST };
