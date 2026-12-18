/**
 * A Heart that runs in the browser: the same rules engine as firmware/waku_node/waku_heart.h, so a
 * kit's controls can be tried before the box arrives, and the controller can be tested without boards.
 *
 * It speaks the same messages as the real Heart (protocol.ts) and adds one the real one doesn't send:
 * `ports`, a live view of every output (wheel speed, servo angle, light colour) for the on-screen set.
 */
import type { FromHeart, PlayAction, PlayGame, PortView, ToHeart } from "./protocol";

export interface SimPort { name: string; kind: PortView["kind"]; does?: string }
export interface SimNode { id: string; label?: string; ports: SimPort[] }

const FX = ["off", "solid", "flash", "sweep", "rainbow", "breathe"];
const STREAM_MS = 50;

/** Guess the parts of a set from its game file alone (used when the plan's node list isn't at hand). */
export function nodesFromGame(game: PlayGame): SimNode[] {
  const map = new Map<string, Map<string, PortView["kind"]>>();
  const put = (ref: string, kind: PortView["kind"], strong = false) => {
    const [node, port] = ref.split(".");
    if (!node || !port) return;
    if (!map.has(node)) map.set(node, new Map());
    const m = map.get(node)!;
    if (strong || !m.has(port)) m.set(port, kind);
  };
  for (const d of game.drive) { put(`${d.node}.${d.left}`, "motor", true); put(`${d.node}.${d.right}`, "motor", true); }
  for (const l of game.loops) put(`${l.node}.${l.port}`, l.min < 0 ? "motor" : "servo", true);
  for (const c of game.controls) if (c.type === "slider" && c.target) put(c.target, "servo");
  const walk = (list: PlayAction[]) => {
    for (const a of list) {
      const op = String(a[0]);
      const ref = typeof a[1] === "string" ? a[1] : "";
      if (op === "fx") put(ref, "leds", true);
      else if (op === "text") put(ref, "display", true);
      else if (op === "play") put(ref, "sound", true);
      else if (op === "pulse" || op === "set" || op === "toggle") put(ref, Number(a[2]) > 1 ? "servo" : "switch");
      else if (op === "after" && Array.isArray(a[2])) walk(a[2] as PlayAction[]);
    }
  };
  for (const r of game.rules) {
    const m = /^(beam|touch|button|sensor):(.+)$/.exec(r.on);
    if (m) put(m[2], m[1] === "sensor" ? "analog" : (m[1] as PortView["kind"]), true);
    walk(r.do);
  }
  map.set("heart", map.get("heart") ?? new Map());
  return [...map.entries()].sort(([a], [b]) => (a === "heart" ? -1 : b === "heart" ? 1 : 0)).map(([id, ports]) => ({ id, ports: [...ports.entries()].map(([name, kind]) => ({ name, kind })) }));
}

interface PortState { kind: PortView["kind"]; val: number; fx: number; color: number; fxUntil: number; fxBack: { fx: number; color: number }; text: string }

export class SimHeart {
  private game: PlayGame;
  private games: { id: string; label: string; game: PlayGame; nodes?: SimNode[] }[];
  private gameId: string;
  private ports = new Map<string, PortState>();
  private nodeList: SimNode[] = [];
  private awake = false;
  private scores: [string, number][] = [];
  private timers: { due: number; run: () => void }[] = [];
  private joys = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, at: 0 }));
  private listeners: ((m: FromHeart) => void)[] = [];
  private tick: ReturnType<typeof setInterval> | null = null;
  private lastPorts = 0;
  private players = 0;
  private testUntil = 0;
  readonly kit: string;
  private hash = "";

  constructor(opts: { kit: string; games: { id: string; label: string; game: PlayGame; nodes?: SimNode[] }[] }) {
    this.kit = opts.kit;
    this.games = opts.games;
    this.gameId = opts.games[0].id;
    this.game = opts.games[0].game;
    this.setNodes(opts.games[0].nodes ?? nodesFromGame(this.game));
  }

  private setNodes(nodes: SimNode[]) {
    this.nodeList = nodes;
    this.ports.clear();
    for (const n of nodes) for (const p of n.ports) this.ports.set(`${n.id}.${p.name}`, { kind: p.kind, val: p.kind === "servo" ? 90 : 0, fx: 0, color: 0, fxUntil: 0, fxBack: { fx: 0, color: 0 }, text: "" });
  }

  connect(fn: (m: FromHeart) => void) {
    this.listeners.push(fn);
    if (!this.tick) this.tick = setInterval(() => this.stream(), STREAM_MS);
    setTimeout(() => { this.greet(); this.say("Simulated set ready. Tap Wake it up."); }, 60);
  }
  /** What a Heart sends a phone that just connected. */
  greet() { this.sendInfo(); this.sendGame(); this.sendScore(); this.sendNodes(); }
  disconnect() { this.listeners = []; if (this.tick) clearInterval(this.tick); this.tick = null; }

  private emit(m: FromHeart) { for (const f of this.listeners) f(m); }
  private say(m: string) { this.emit({ t: "say", m }); }

  private sendInfo() { this.emit({ t: "info", kit: this.kit, order: "", fw: "simulated", installed: this.gameId, hash: this.hash }); }
  private sendGame() {
    this.emit({ t: "game", id: this.gameId, name: this.game.name, controls: this.game.controls, games: this.games.map((g) => ({ id: g.id, label: g.label })), drive: this.game.drive, score: hasScore(this.game) });
    this.emit({ t: "awake", v: this.awake });
  }
  private sendScore() { this.emit({ t: "score", s: Object.fromEntries(this.scores) }); }
  private sendNodes() { this.emit({ t: "nodes", list: this.nodeList.filter((n) => n.id !== "heart").map((n) => ({ name: n.id, on: true, rssi: -40 - n.ports.length, ports: n.ports.length })) }); }

  /** Something happened on the set itself: a beam broke, a button on the set was pressed. */
  trigger(event: string) { if (this.awake) this.fire(event); }

  /** The events a person can make happen on the simulated set (goals, chimneys, touch points). */
  sensorEvents(): { event: string; label: string }[] {
    return this.game.rules.filter((r) => /^(beam|touch|button|sensor):/.test(r.on)).map((r) => {
      const [kind, ref] = r.on.split(":");
      const [node, port] = ref.split(".");
      const verb = kind === "beam" ? "Break the beam" : kind === "touch" ? "Touch" : kind === "sensor" ? "Shine on" : "Press";
      return { event: r.on, label: `${verb}: ${node} ${port}` };
    });
  }

  receive(m: ToHeart) {
    switch (m.t) {
      case "hello": this.sendInfo(); break;
      case "join": { const p = Math.max(0, Math.min(3, m.want ?? this.players)); this.players = Math.max(this.players, p + 1); this.emit({ t: "you", p, players: this.players }); break; }
      case "joy": { const j = this.joys[Math.max(0, Math.min(3, m.p | 0))]; j.x = m.x; j.y = m.y; j.at = Date.now(); break; }
      case "btn": {
        if (!this.awake) break;
        const p = m.p ?? 0;
        const own = `btn:${m.id}${p > 0 ? p + 1 : ""}`;
        this.fire(p > 0 && this.game.rules.some((r) => r.on === own) ? own : `btn:${m.id}`);
        break;
      }
      case "val": {
        if (!this.awake) break;
        const c = this.game.controls.find((x) => x.type === "slider" && x.id === m.id);
        const st = c?.target ? this.ports.get(c.target) : undefined;
        if (st && c) st.val = Math.max(c.min ?? 0, Math.min(c.max ?? 180, Math.round(m.v)));
        break;
      }
      case "wake": this.awake = true; this.fire("wake"); this.emit({ t: "awake", v: true }); break;
      case "load": { const g = this.games.find((x) => x.id === m.id); if (g) this.load(g.id, g.game, g.nodes); break; }
      case "install": this.hash = m.hash; this.load("kit", m.game); this.sendInfo(); break;
      case "test": this.testUntil = Date.now() + 1500; this.say("Self-test: every part moves and lights up once."); for (const [, st] of this.ports) if (st.kind === "leds") { st.fx = 2; st.color = 0xffffff; st.fxUntil = Date.now() + 1200; st.fxBack = { fx: 0, color: 0 }; } break;
    }
  }

  private load(id: string, game: PlayGame, nodes?: SimNode[]) {
    this.gameId = id; this.game = game; this.awake = false; this.scores = []; this.timers = [];
    this.setNodes(nodes ?? nodesFromGame(game));
    this.sendGame(); this.sendScore(); this.sendNodes(); this.say("Game loaded. Tap Wake it up.");
  }

  private fire(event: string) { for (const r of this.game.rules) if (r.on === event) this.runList(r.do); }
  private runList(list: PlayAction[]) { for (const a of list) this.run(a); }
  private later(ms: number, run: () => void) { this.timers.push({ due: Date.now() + ms, run }); }

  private run(a: PlayAction) {
    const op = String(a[0]);
    const st = typeof a[1] === "string" ? this.ports.get(a[1]) : undefined;
    const n = (i: number, d: number) => (typeof a[i] === "number" ? (a[i] as number) : d);
    if (op === "set") { if (st) st.val = n(2, 0); }
    else if (op === "toggle") { if (st) st.val = st.val ? 0 : n(2, 1); }
    else if (op === "pulse" || op === "play") { if (st) { st.val = n(2, 1); const back = op === "play" ? 0 : n(4, 0); this.later(op === "play" ? 300 : n(3, 200), () => { st.val = back; }); } }
    else if (op === "text") { if (st) st.text = String(a[2] ?? ""); }
    else if (op === "fx") {
      if (st) {
        const fx = Math.max(0, FX.indexOf(String(a[2] ?? "off")));
        const color = parseInt(String(a[3] ?? "#000000").replace("#", ""), 16) || 0;
        const ms = n(4, 0);
        if (ms > 0) { if (!st.fxUntil) st.fxBack = { fx: st.fx, color: st.color }; st.fx = fx; st.color = color; st.fxUntil = Date.now() + ms; }
        else { st.fx = fx; st.color = color; st.fxUntil = 0; st.fxBack = { fx, color }; }
      }
    }
    else if (op === "score") { const team = String(a[1] ?? "team"); const e = this.scores.find(([t]) => t === team); if (e) e[1] += n(2, 1); else if (this.scores.length < 4) this.scores.push([team, n(2, 1)]); this.sendScore(); }
    else if (op === "sound") this.emit({ t: "sound", n: String(a[1] ?? "") });
    else if (op === "say") this.say(String(a[1] ?? ""));
    else if (op === "after" && Array.isArray(a[2])) { const list = a[2] as PlayAction[]; this.later(n(1, 0), () => this.runList(list)); }
  }

  private stream() {
    const now = Date.now();
    const due = this.timers.filter((t) => t.due <= now);
    this.timers = this.timers.filter((t) => t.due > now);
    for (const t of due) t.run();
    for (const [, st] of this.ports) if (st.fxUntil && now > st.fxUntil) { st.fx = st.fxBack.fx; st.color = st.fxBack.color; st.fxUntil = 0; }
    if (now - this.lastPorts < 100 || !this.listeners.length) return;
    this.lastPorts = now;
    const out = new Map<string, number>();
    if (this.awake) {
      for (const L of this.game.loops) { const ph = (now % L.period) / L.period; out.set(`${L.node}.${L.port}`, Math.round(L.min + (L.max - L.min) * (0.5 + 0.5 * Math.sin(ph * Math.PI * 2)))); }
      for (const D of this.game.drive) {
        const j = this.joys[D.player] ?? this.joys[0];
        const fresh = now - j.at < 300;
        const x = fresh ? j.x : 0, y = fresh ? j.y : 0;
        out.set(`${D.node}.${D.left}`, Math.max(-100, Math.min(100, Math.round(((y + x) * D.speed) / 100))));
        out.set(`${D.node}.${D.right}`, Math.max(-100, Math.min(100, Math.round(((y - x) * D.speed) / 100))));
      }
    }
    const testing = now < this.testUntil;
    const phase = testing ? Math.floor((this.testUntil - now) / 500) : 0;
    const list: PortView[] = [];
    for (const [ref, st] of this.ports) {
      const [node, port] = ref.split(".");
      let value = out.has(ref) ? out.get(ref)! : st.val;
      if (!this.awake && st.kind === "motor") value = 0;
      if (testing) value = st.kind === "servo" ? [90, 120, 60][phase] ?? 90 : st.kind === "motor" ? [0, 40, -40][phase] ?? 0 : st.kind === "switch" || st.kind === "light" ? (phase === 1 ? 1 : 0) : value;
      list.push({ node, port, kind: st.kind, value, fx: FX[st.fx], color: `#${st.color.toString(16).padStart(6, "0")}`, text: st.text || undefined });
    }
    this.emit({ t: "ports", list });
  }
}

/** Does any rule keep score? Then the controller shows a scoreboard from the start. */
export function hasScore(game: PlayGame): boolean {
  const walk = (list: PlayAction[]): boolean => list.some((a) => a[0] === "score" || (a[0] === "after" && Array.isArray(a[2]) && walk(a[2] as PlayAction[])));
  return game.rules.some((r) => walk(r.do));
}
