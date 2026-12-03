import { Hono } from "hono";
import { UnauthorizedException } from "../../common/exceptions/http.exception.js";
import { handleMcpRequest, methodNotAllowed, readBearer } from "../../common/mcp/json-rpc.js";
import { requireAuth } from "../../common/middleware/auth.middleware.js";
import { createConnection, deleteConnection, listConnections, verifyConnectionKey } from "./core-mcp-connections.service.js";
import { createSetupCode, redeemSetupCode, SETUP_CODE_PREFIX } from "./core-mcp-setup-code.service.js";
import { coreMcpServer, listCoreToolGroups } from "./core-mcp.tools.js";

export const CORE_MCP_PATH = "/mcp/core";

export const coreMcpEndpoint = new Hono();

coreMcpEndpoint.get("/", () => methodNotAllowed());
coreMcpEndpoint.delete("/", () => methodNotAllowed());

coreMcpEndpoint.post("/", async (c) => {
  const token = readBearer(c.req.header("authorization"));
  if (!token || !(await verifyConnectionKey(token))) throw new UnauthorizedException("Invalid or disconnected Core MCP key. Connect again with a setup code from the Connect page.");
  return handleMcpRequest(c.req.raw, coreMcpServer);
});

type ExchangeBody = { code: string; name?: string; client?: string };

function readExchangeBody(body: string): ExchangeBody {
  const text = body.trim();
  const str = (value: unknown) => (typeof value === "string" ? value.trim() : undefined);
  if (text.startsWith("{")) {
    try {
      const json = JSON.parse(text) as Record<string, unknown>;
      return { code: str(json.code) ?? "", name: str(json.name), client: str(json.client) };
    } catch {
      return { code: "" };
    }
  }
  if (!text.includes("=")) return { code: text };
  const form = new URLSearchParams(text);
  return { code: str(form.get("code")) ?? "", name: str(form.get("name")), client: str(form.get("client")) };
}

coreMcpEndpoint.post("/exchange", async (c) => {
  const body = readExchangeBody(await c.req.text());
  const valid = body.code.startsWith(SETUP_CODE_PREFIX) && redeemSetupCode(body.code);
  const headers = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" };
  if (!valid) return new Response(`Setup code is invalid, expired or already used. Codes last 10 minutes and work once. Copy a new setup prompt from the Agent Hands Connect page.\n`, { status: 401, headers });
  const { key } = await createConnection({ name: body.name, client: body.client });
  return new Response(key, { headers });
});

export const coreMcpAdmin = new Hono();

coreMcpAdmin.use("*", requireAuth);

coreMcpAdmin.get("/", async (c) => {
  const groups = listCoreToolGroups();
  return c.json({ path: CORE_MCP_PATH, toolCount: groups.reduce((sum, g) => sum + g.tools.length, 0), groups });
});

coreMcpAdmin.post("/setup-code", (c) => c.json(createSetupCode()));

coreMcpAdmin.get("/connections", async (c) => c.json(await listConnections()));

coreMcpAdmin.delete("/connections/:id", async (c) => {
  await deleteConnection(c.req.param("id"));
  return c.json({ ok: true });
});
