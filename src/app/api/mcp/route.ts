import { findMcpTool, inventory, toolList } from "@/mcp/registry";

/* The MCP server.
 *
 * Taken from the enterprise diagram: an agent engine talking to an MCP host, which talks to an
 * MCP server, which owns a registry of custom tools. Zin's registry was only reachable by Zin's
 * own agent; this endpoint hands it to any MCP client (Claude Desktop, Cursor, another agent)
 * over the protocol — keyless, account-free, read-only.
 *
 * Transport: Streamable HTTP, the single-endpoint form. A JSON-RPC message goes in as a POST and
 * the answer comes back as application/json. No session id is issued, which the specification
 * allows for a stateless server.
 *
 * Limits: 60 calls a minute per address, 32 KB a body, 15 s a tool. Anything that spends free GPU
 * minutes, writes to an account or opens a shell stays out of this registry on purpose.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const VERSION = "2025-06-18";
const SERVER = { name: "zin", title: "Zin AI studio — tool registry", version: "1.0.0" };
const MAX_BODY = 32_000;
const PER_MINUTE = 60;

/* A serverless function is not a place for a real rate limiter, but a burst guard still keeps one
   caller from hammering a free endpoint. Kept per instance. */
const seen = new Map<string, { count: number; reset: number }>();
function overLimit(address: string): boolean {
  const now = Date.now();
  const row = seen.get(address);
  if (!row || now > row.reset) {
    seen.set(address, { count: 1, reset: now + 60_000 });
    return false;
  }
  row.count += 1;
  return row.count > PER_MINUTE;
}

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, authorization, mcp-protocol-version, mcp-session-id",
  "access-control-expose-headers": "mcp-protocol-version",
  "cache-control": "no-store",
};

type RpcId = string | number | null;
type RpcRequest = { jsonrpc?: string; id?: RpcId; method?: string; params?: Record<string, unknown> };

function reply(id: RpcId, result: unknown) {
  return Response.json({ jsonrpc: "2.0", id, result }, { headers: { ...cors, "mcp-protocol-version": VERSION } });
}

function fail(id: RpcId, code: number, message: string) {
  return Response.json({ jsonrpc: "2.0", id, error: { code, message } }, { headers: cors });
}

async function handle(message: RpcRequest): Promise<Response | null> {
  const id = message.id ?? null;
  const method = typeof message.method === "string" ? message.method : "";
  /* a notification has no id: it is acknowledged, not answered */
  const notices = new Set(["notifications/initialized", "notifications/cancelled", "notifications/roots/list_changed"]);

  if (notices.has(method)) return new Response(null, { status: 202, headers: cors });

  switch (method) {
    case "initialize": {
      const asked = message.params && typeof message.params.protocolVersion === "string" ? message.params.protocolVersion : VERSION;
      return reply(id, {
        /* echo the version the client asked for when it is a known one, so old clients connect */
        protocolVersion: ["2024-11-05", "2025-03-26", "2025-06-18"].includes(asked) ? asked : VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER,
        instructions:
          "Zin's read-only tool registry: what the studio holds, its command book (Darija included), its Linux tools, its real conversion matrix, its repository radar, its methods, its skill scanner and open paper search.",
      });
    }
    case "ping":
      return reply(id, {});
    case "tools/list":
      return reply(id, { tools: toolList() });
    case "tools/call": {
      const name = message.params && typeof message.params.name === "string" ? message.params.name : "";
      const args = (message.params?.arguments as Record<string, unknown> | undefined) ?? {};
      const tool = findMcpTool(name);
      if (!tool) return fail(id, -32602, `No tool called "${name}". Call tools/list.`);
      try {
        const text = await Promise.race([
          tool.run(args),
          new Promise<string>((_, reject) => setTimeout(() => reject(new Error("the tool took longer than 15 s")), 15_000)),
        ]);
        return reply(id, { content: [{ type: "text", text }], isError: false });
      } catch (caught) {
        return reply(id, {
          content: [{ type: "text", text: caught instanceof Error ? caught.message : String(caught) }],
          isError: true,
        });
      }
    }
    /* resources and prompts are not offered; saying so is part of the protocol */
    case "resources/list":
      return reply(id, { resources: [] });
    case "prompts/list":
      return reply(id, { prompts: [] });
    case "completion/complete":
      return reply(id, { completion: { values: [], total: 0, hasMore: false } });
    default:
      return fail(id, -32601, `Method not found: ${method}`);
  }
}

export async function POST(request: Request) {
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (overLimit(address)) return Response.json({ error: "Too many calls — 60 a minute." }, { status: 429, headers: cors });

  const raw = await request.text();
  if (raw.length > MAX_BODY) return Response.json({ error: "Body too big (32 KB)." }, { status: 413, headers: cors });

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400, headers: cors });
  }

  if (Array.isArray(parsed)) {
    if (!parsed.length) return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Empty batch" } }, { status: 400, headers: cors });
    const answers: unknown[] = [];
    for (const item of parsed.slice(0, 20)) {
      const answer = await handle(item as RpcRequest);
      if (answer) answers.push(await answer.json());
    }
    return Response.json(answers, { headers: cors });
  }

  const answer = await handle(parsed as RpcRequest);
  return answer ?? new Response(null, { status: 202, headers: cors });
}

/** A person pasting the address in a browser gets the card, not an error. */
export async function GET() {
  const counts = inventory();
  return Response.json(
    {
      ...SERVER,
      protocolVersion: VERSION,
      transport: "streamable-http",
      endpoint: "/api/mcp",
      keyless: true,
      readOnly: true,
      tools: toolList().map((tool) => tool.name),
      inventory: counts,
      connect: {
        mcpServers: { zin: { type: "http", url: "/api/mcp" } },
        note: "Paste the object with the full address of this site in your MCP client's config. Nothing to install, no key.",
      },
      say: `Zin exposes ${toolList().length} read-only tools to MCP clients. No shell, no GPU spend and no account writes.`,
    },
    { headers: cors },
  );
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: cors });
}
