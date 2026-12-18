/**
 * Handing a kit's game file from the Wishbrick site (https) to the Heart's own page (http on the
 * set's Wi-Fi). An https page may not talk to http://192.168.4.1, but it may open it, and the URL
 * fragment (#...) never leaves the phone. So the site opens http://192.168.4.1/#k=<kit>&h=<hash>&g=<game>
 * and the Heart's page installs the game on the Heart if it doesn't have it yet.
 */
import { gameHash, type PlayGame } from "./protocol";

export const HEART_URL = "http://192.168.4.1/";

function b64urlEncode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(s: string): string {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function handoffUrl(kit: string, game: PlayGame, opts: { player?: number; base?: string } = {}): string {
  const p = new URLSearchParams();
  p.set("k", kit);
  p.set("h", gameHash(game));
  p.set("g", b64urlEncode(JSON.stringify(game)));
  if (opts.player) p.set("p", String(opts.player + 1));
  return `${opts.base ?? HEART_URL}#${p.toString()}`;
}

export function readHandoff(hash: string): { kit: string; hash: string; game: PlayGame; player?: number } | null {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const k = p.get("k"), g = p.get("g");
  if (!k || !g) return null;
  try {
    const game = JSON.parse(b64urlDecode(g)) as PlayGame;
    if (!game || !Array.isArray(game.rules) || !Array.isArray(game.controls)) return null;
    const pl = Number(p.get("p"));
    return { kit: k.slice(0, 40), hash: p.get("h") || gameHash(game), game, player: pl >= 2 && pl <= 4 ? pl - 1 : undefined };
  } catch {
    return null;
  }
}
