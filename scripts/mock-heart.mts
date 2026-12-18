// @ts-nocheck -- dev tool run with `npx -p ws`; ws is not a project dependency, so the app build skips checking it
/**
 * A pretend Heart on your computer, for testing the phone controller without boards.
 * Runs the same rules engine as the browser simulation (src/lib/play/engine.ts) behind a WebSocket
 * on port 81 like the real Heart, hands out player slots per phone, and serves the Heart's page.
 *
 *   npx -y -p esbuild -p tsx -p ws tsx scripts/mock-heart.mts [kickoff|santa]
 *   then open http://localhost:8080/ (second player: http://localhost:8080/?p=2)
 */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { WebSocketServer, type WebSocket } from "ws";
import { SimHeart } from "../src/lib/play/engine";
import { BUILT_IN_KITS } from "../src/lib/play/games";
import { gameHash, type FromHeart, type ToHeart } from "../src/lib/play/protocol";

export function startMockHeart(opts: { wsPort?: number; httpPort?: number; kit?: string; quiet?: boolean } = {}) {
  const first = BUILT_IN_KITS.find((k) => k.id === opts.kit) ?? BUILT_IN_KITS[0];
  const sim = new SimHeart({ kit: "", games: [first, ...BUILT_IN_KITS.filter((k) => k !== first)].map((k) => ({ id: k.id, label: k.title, game: k.game, nodes: k.nodes })) });
  let installedHash = "";
  const slot = new Map<WebSocket, number>();
  const wss = new WebSocketServer({ port: opts.wsPort ?? 81 });
  const all = () => [...wss.clients].filter((c) => c.readyState === 1);
  sim.connect((m: FromHeart) => {
    if (m.t === "ports") return; // the real Heart doesn't send these
    const out = m.t === "info" ? { ...m, fw: "mock", order: "TEST-0001", hash: installedHash } : m;
    for (const c of all()) c.send(JSON.stringify(out));
  });
  wss.on("connection", (ws) => {
    slot.set(ws, -1);
    ws.on("close", () => slot.delete(ws));
    ws.on("message", (raw) => {
      let m: ToHeart;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (!opts.quiet) console.log("phone ->", JSON.stringify(m).slice(0, 120));
      if (m.t === "join") {
        const taken = new Set([...slot.entries()].filter(([c, p]) => c !== ws && p >= 0).map(([, p]) => p));
        let p = m.want != null && m.want >= 0 && m.want < 4 && !taken.has(m.want) ? m.want : -1;
        for (let i = 0; p < 0 && i < 4; i++) if (!taken.has(i)) p = i;
        slot.set(ws, Math.max(0, p));
        ws.send(JSON.stringify({ t: "you", p: Math.max(0, p), players: [...slot.values()].filter((x) => x >= 0).length }));
        return;
      }
      if (m.t === "install") { installedHash = m.hash || gameHash(m.game); }
      sim.receive(m);
    });
    sim.greet();
  });
  const http = createServer((req, res) => {
    try { res.writeHead(200, { "content-type": "text/html" }); res.end(readFileSync("public/play/heart.html")); }
    catch { res.writeHead(404); res.end("Run scripts/build-controller.mts first"); }
  }).listen(opts.httpPort ?? 8080);
  return { close() { wss.close(); http.close(); sim.disconnect(); }, sim };
}

if (process.argv[1]?.includes("mock-heart")) {
  startMockHeart({ kit: process.argv[2] });
  console.log("Mock Heart: ws on :81, page on http://localhost:8080/");
}
