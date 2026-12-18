/**
 * The phone <-> Heart link (WAKU Engine v0, see firmware/waku_node/waku_heart.h and
 * .task-notes/shared/living-kit-contract.md section 3).
 *
 * WebSocket `ws://<heart>:81/`, JSON text frames. These types are a superset of the game JSON the
 * life planner writes (`WakuGame` in src/lib/life/plan.ts): the controller also understands sliders.
 * No imports on purpose: this file is bundled into the page the Heart serves.
 */

export interface PlayControl {
  type: "joystick" | "button" | "slider";
  id?: string;
  label?: string;
  big?: boolean;
  toggle?: boolean;
  player?: number;
  /** slider only: which port it sets ("node.port") and its range */
  target?: string;
  min?: number;
  max?: number;
}

export type PlayAction = (string | number | PlayAction[])[];

export interface PlayGame {
  name: string;
  controls: PlayControl[];
  drive: { player: number; node: string; left: string; right: string; speed: number }[];
  loops: { node: string; port: string; min: number; max: number; period: number }[];
  rules: { on: string; do: PlayAction[] }[];
}

/** One part of the set as the phone sees it. */
export interface PlayNode {
  name: string;
  on: boolean;
  rssi: number;
  ports: number;
}

/** What the phone shows about each output while the set runs (simulated Heart only). */
export interface PortView {
  node: string;
  port: string;
  kind: "motor" | "servo" | "switch" | "leds" | "light" | "sound" | "display" | "beam" | "button" | "touch" | "analog";
  value: number;
  fx?: string;
  color?: string;
  text?: string;
}

export type ToHeart =
  | { t: "hello"; app: string; v: string }
  | { t: "join"; want?: number }
  | { t: "joy"; p: number; x: number; y: number }
  | { t: "btn"; id: string; p?: number }
  | { t: "val"; id: string; v: number }
  | { t: "wake" }
  | { t: "load"; id: string }
  | { t: "test" }
  | { t: "install"; kit: string; hash: string; game: PlayGame };

export type FromHeart =
  | { t: "game"; id: string; name: string; controls: PlayControl[]; games: { id: string; label: string }[]; drive?: PlayGame["drive"]; score?: boolean }
  | { t: "awake"; v: boolean }
  | { t: "say"; m: string }
  | { t: "sound"; n: string }
  | { t: "score"; s: Record<string, number> }
  | { t: "nodes"; list: PlayNode[] }
  | { t: "info"; kit: string; order: string; fw: string; ap?: string; installed?: string; hash?: string }
  | { t: "you"; p: number; players: number }
  | { t: "ports"; list: PortView[] };

/** Anything that carries messages to and from a Heart: the real one over Wi-Fi, or the one in the browser. */
export interface HeartLink {
  send(m: ToHeart): void;
  onMessage(fn: (m: FromHeart) => void): void;
  onState(fn: (s: "connecting" | "open" | "closed") => void): void;
  close(): void;
  readonly simulated: boolean;
}

export const APP_VERSION = "play-1";

/** A short stable hash of a game file, so the phone can tell whether the Heart already has it. */
export function gameHash(game: PlayGame): string {
  const s = JSON.stringify(game);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36);
}
