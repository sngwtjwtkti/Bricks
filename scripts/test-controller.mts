// @ts-nocheck -- dev tool run with `npx -p ws`; ws is not a project dependency, so the app build skips checking it
/**
 * Checks the phone <-> Heart conversation against the mock Heart: two phones, player slots,
 * installing a kit's game, waking, driving, buttons per player, score, self-test.
 *   npx -y -p esbuild -p tsx -p ws tsx scripts/test-controller.mts
 */
import WebSocket from "ws";
import { startMockHeart } from "./mock-heart.mts";
import { deckFor } from "../src/lib/play/layout";
import { readHandoff, handoffUrl } from "../src/lib/play/handoff";
import { BUILT_IN_KITS } from "../src/lib/play/games";
import { gameHash, type FromHeart } from "../src/lib/play/protocol";

const WS = 8181;
let fails = 0;
const ok = (c: unknown, what: string) => { console.log(`${c ? "ok  " : "FAIL"} ${what}`); if (!c) fails++; };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function phone() {
  const ws = new WebSocket(`ws://127.0.0.1:${WS}/`);
  const got: FromHeart[] = [];
  ws.on("message", (d) => got.push(JSON.parse(String(d))));
  return { ws, got, send: (m: object) => ws.send(JSON.stringify(m)), open: new Promise((r) => ws.on("open", r)), last: <T extends FromHeart["t"]>(t: T) => [...got].reverse().find((m) => m.t === t) as Extract<FromHeart, { t: T }> | undefined };
}

async function main() {
  const heart = startMockHeart({ wsPort: WS, httpPort: 8182, quiet: true });
  const sounds: string[] = [];
  const a = phone(), b = phone();
  await Promise.all([a.open, b.open]);
  a.send({ t: "hello", app: "test", v: "1" }); a.send({ t: "join", want: 0 });
  await wait(100);
  b.send({ t: "hello", app: "test", v: "1" }); b.send({ t: "join", want: 0 });
  await wait(200);
  ok(a.last("you")?.p === 0, "first phone is player 1");
  ok(b.last("you")?.p === 1, "second phone asking for player 1 gets player 2");
  ok(a.last("game")?.name === "Kickoff", "game file arrives");
  ok(a.last("game")?.score === true, "Kickoff says it keeps score");

  const kick = BUILT_IN_KITS[0];
  ok(deckFor(kick.game, 0).joystick && deckFor(kick.game, 1).joystick, "both players get a joystick in Kickoff");
  ok(deckFor(kick.game, 0).hero?.id === "kick", "Kick is the big button");
  ok(!deckFor(BUILT_IN_KITS[1].game, 0).joystick, "Santa has no joystick");

  // hand-off URL round trip
  const url = handoffUrl("d-test", kick.game, { player: 1 });
  const back = readHandoff(url.split("#")[1]);
  ok(url.startsWith("http://192.168.4.1/#") && back?.kit === "d-test" && back.player === 1 && JSON.stringify(back.game) === JSON.stringify(kick.game), `hand-off URL carries the game (${url.length} chars)`);

  // install a game
  const custom = { ...kick.game, name: "My test kit" };
  a.send({ t: "install", kit: "d-test", hash: gameHash(custom), game: custom });
  await wait(250);
  ok(a.last("game")?.name === "My test kit" && b.last("game")?.name === "My test kit", "installed game reaches both phones");
  ok(a.last("info")?.hash === gameHash(custom), "Heart reports the installed game's hash");

  // wake, drive, buttons
  a.got.length = 0; b.got.length = 0;
  a.send({ t: "wake" });
  await wait(200);
  ok(a.last("awake")?.v === true, "set wakes up");
  ok(a.got.some((m) => m.t === "sound" && m.n === "wake"), "wake sound plays on the phone");
  heart.sim.connect((m) => { if (m.t === "sound") sounds.push(m.n); });
  const portsSeen: number[] = [];
  heart.sim.connect((m) => { if (m.t === "ports") { const w = m.list.find((p) => p.node === "rival" && p.port === "wheelL"); if (w) portsSeen.push(w.value); } });
  for (let i = 0; i < 6; i++) { b.send({ t: "joy", p: 1, x: 0, y: 100 }); await wait(50); }
  ok(portsSeen.some((v) => v === 90), "player 2's joystick drives the rival forward at 90%");
  b.send({ t: "btn", id: "kick", p: 1 });
  await wait(150);
  ok(sounds.includes("kick"), "player 2's Kick runs the rival's kick rule");
  heart.sim.trigger("beam:stadium.goalR");
  await wait(150);
  ok(a.last("score")?.s.orange === 1, "a goal adds to the score on every phone");
  a.send({ t: "test" });
  await wait(150);
  ok(a.got.some((m) => m.t === "say" && /Self-test/.test(m.m)), "self-test runs");

  a.ws.close(); b.ws.close(); heart.close();
  console.log(fails ? `\n${fails} failed` : "\nall passed");
  process.exit(fails ? 1 : 0);
}
main();
