/**
 * A small MCP server (Streamable HTTP, stateless JSON responses) so AI assistants can design and order kits.
 * Spec: JSON-RPC 2.0 over POST. Supports initialize, ping, tools/list and tools/call.
 */
import { apiCreateDesign, apiEditDesign, apiGetDesign, apiOrder, apiOrderStatus, apiLife, apiParts, apiQuote } from "./api";
import { BRAND } from "./brand";
import { DesignError, type Actor } from "./designs";

export const MCP_PROTOCOL = "2025-06-18";

type Tool = { name: string; description: string; inputSchema: Record<string, unknown>; run: (actor: Actor, a: Record<string, unknown>) => Promise<unknown> };

const str = (description: string) => ({ type: "string", description });

export const TOOLS: Tool[] = [
  {
    name: "design_model",
    description: `Start designing a buildable brick model from a description. Returns a design id right away; the design takes 10 to 60 seconds. Call get_design until status is "ready".`,
    inputSchema: {
      type: "object",
      properties: {
        prompt: str("What to build, e.g. 'a red fire truck with a ladder'. No brand names or characters."),
        tier: { type: "string", enum: ["small", "medium", "large"], description: "Kit size: small up to 150 pieces, medium up to 300, large up to 600. Default medium." },
      },
      required: ["prompt"],
    },
    run: (actor, a) => apiCreateDesign(actor, a, "mcp"),
  },
  {
    name: "get_design",
    description: "Get a design's status, piece count, stability check, notes and file links (booklet PDF, LDraw, parts CSV, BrickLink XML, picture).",
    inputSchema: { type: "object", properties: { id: str("Design id"), version: { type: "integer", description: "Optional version; default latest" } }, required: ["id"] },
    run: (actor, a) => apiGetDesign(actor, String(a.id), { version: Number(a.version) || undefined }),
  },
  {
    name: "edit_design",
    description: "Change a ready design in plain words, e.g. 'make it blue' or 'add a baseplate'. Makes a new version; poll get_design until ready.",
    inputSchema: { type: "object", properties: { id: str("Design id"), instruction: str("What to change") }, required: ["id", "instruction"] },
    run: (actor, a) => apiEditDesign(actor, String(a.id), a.instruction),
  },
  {
    name: "get_parts",
    description: "List every part in a design: part number, name, colour and quantity.",
    inputSchema: { type: "object", properties: { id: str("Design id"), version: { type: "integer" } }, required: ["id"] },
    run: (actor, a) => apiParts(actor, String(a.id), Number(a.version) || undefined),
  },
  {
    name: "bring_to_life",
    description: "Plan a living version of a design: which parts move, light up or sense, the boards, motors, lights and sensors for each, the pin wiring, the electronics cost, and the game the Heart runs (phone controls and rules).",
    inputSchema: { type: "object", properties: { id: str("Design id"), version: { type: "integer" } }, required: ["id"] },
    run: (actor, a) => apiLife(actor, String(a.id), Number(a.version) || undefined),
  },
  {
    name: "quote_kit",
    description: "Price a kit for a design (or a piece count) shipped to a country. Prices in USD; tax is added at checkout.",
    inputSchema: { type: "object", properties: { designId: str("Design id"), pieces: { type: "integer" }, country: str("Two-letter country code, e.g. US, GB, DE"), alive: { type: "boolean", description: "Include the make-it-alive electronics (needs designId)" } } },
    run: (actor, a) => apiQuote(actor, a),
  },
  {
    name: "order_kit",
    description: "Start an order for a design and get a checkout link. This never charges anyone: the person must open checkoutUrl and pay themselves. Always show them the link and the price.",
    inputSchema: {
      type: "object",
      properties: { designId: str("Design id"), version: { type: "integer" }, country: str("Two-letter country code"), email: str("Email for order updates (optional)"), alive: { type: "boolean", description: "Add the electronics that bring this set to life (see bring_to_life for what is in it and the price)" } },
      required: ["designId", "country"],
    },
    run: (actor, a) => apiOrder(actor, a),
  },
  {
    name: "order_status",
    description: "Check an order by id or order number (WB-...): status, tracking link.",
    inputSchema: { type: "object", properties: { id: str("Order id or number") }, required: ["id"] },
    run: (actor, a) => apiOrderStatus(actor, String(a.id)),
  },
];

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const fail = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Handles one JSON-RPC message. Returns null for notifications (no reply). */
export async function handleRpc(msg: Rpc, actor: Actor): Promise<object | null> {
  if (msg.id === undefined || msg.id === null) return null; // notification, e.g. notifications/initialized
  switch (msg.method) {
    case "initialize":
      return ok(msg.id, {
        protocolVersion: typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : MCP_PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: BRAND.name.toLowerCase(), title: BRAND.name, version: "1.0.0" },
        instructions: `${BRAND.name} designs custom brick models from a description and ships them as kits. Design first, poll get_design until ready, then quote_kit and order_kit. bring_to_life shows the electronics that make a set move, light up and play from a phone; order_kit with alive: true adds them. Orders are paid by a person via the checkout link.`,
      });
    case "ping":
      return ok(msg.id, {});
    case "tools/list":
      return ok(msg.id, { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === msg.params?.name);
      if (!tool) return fail(msg.id, -32602, `Unknown tool: ${String(msg.params?.name)}`);
      try {
        const result = await tool.run(actor, (msg.params?.arguments as Record<string, unknown>) ?? {});
        return ok(msg.id, { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: result, isError: false });
      } catch (err) {
        const message = err instanceof DesignError ? err.message : "Something went wrong on our side.";
        if (!(err instanceof DesignError)) console.error("[mcp]", err);
        return ok(msg.id, { content: [{ type: "text", text: message }], isError: true });
      }
    }
    default:
      return fail(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}
