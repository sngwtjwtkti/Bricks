import { apiActor } from "@/lib/api";
import { DesignError } from "@/lib/designs";
import { handleRpc } from "@/lib/mcp";

export const maxDuration = 300;

const reply = (body: unknown, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: body === null ? {} : { "content-type": "application/json" } });

export async function POST(req: Request) {
  let actor;
  try {
    actor = await apiActor(req, "MCP");
  } catch (err) {
    return reply({ jsonrpc: "2.0", id: null, error: { code: -32001, message: err instanceof DesignError ? err.message : "Unauthorized" } }, 401);
  }
  let msg: unknown;
  try {
    msg = await req.json();
  } catch {
    return reply({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  if (Array.isArray(msg)) {
    const out = (await Promise.all(msg.map((m) => handleRpc(m, actor)))).filter(Boolean);
    return out.length ? reply(out) : reply(null, 202);
  }
  const out = await handleRpc(msg as Parameters<typeof handleRpc>[0], actor);
  return out ? reply(out) : reply(null, 202);
}

export function GET() {
  return new Response("This MCP server doesn't stream; send JSON-RPC by POST.", { status: 405, headers: { allow: "POST" } });
}
