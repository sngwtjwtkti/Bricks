/**
 * Fit: where every board, battery and module physically goes in the brick model.
 *
 * Each board gets a bay, tried in this order:
 *   1. inside: a hollow under a roof in its own building, big enough for the board (and battery);
 *   2. plinth: a hidden brick box the plan adds on free baseplate space nearby, styled as a rock,
 *      shed or snowbank, with a lift-off lid;
 *   3. stand: the model stands on a hollow display stand with a hatch at the back;
 *   4. roller: anything that drives sits on a Roller base (wheel servos, battery and board inside).
 * Then every module gets its spot (from where its feature is in the model), how bricks hold it, its
 * wire and how long that wire is, and the build steps that slot the electronics into the booklet.
 * Bricks the plan adds (bays, Roller bases, Technic pins and axles) are listed with part numbers.
 */
import type { Model } from "../engine/build";
import { footprint } from "../engine/extras";
import { ELEC } from "./catalog";
import { MOUNT, SIZE, LIMITS, type Size } from "./hardware";
import type { KitIntent } from "./intent";
import { boardMa, wireCm } from "./kit";
import type { LifeNode, LifePlan, Pt } from "./plan";

export interface Bay {
  kind: "inside" | "plinth" | "stand" | "roller";
  x: number; // min corner, studs
  y: number;
  z: number; // plates
  w: number;
  d: number;
  h: number; // plates
  where: string; // plain words
  reach: string; // how you get to the board later
}
export interface PartFit { port: string; module: string; at: Pt; size: Size | null; mount: string; cable: string; cableCm: number }
export interface BoardFit { node: string; bay: Bay; parts: PartFit[]; mA: number; power: string }
export interface LifeStep { afterStep: number; node: string; title: string; lines: string[] }
export interface BrickLine { part: string; name: string; color: string; qty: number; why: string }

const BANK = SIZE.power_bank!, BOARD = SIZE.board!;
/** What the bay must hold: the board, and under it the power bank (the Heart runs off a charger). */
const baySize = (n: LifeNode) => (n.kind === "heart" ? { w: BOARD.w, d: BOARD.d, h: BOARD.h } : { w: BANK.w, d: BANK.d, h: BANK.h + BOARD.h });
const ROLLER = { w: 14, d: 14, h: 12 };

const BAY_COLOR: Record<LifePlan["theme"], string> = { soccer: "dark gray", christmas: "white", fantasy: "dark gray", town: "reddish brown", general: "dark gray" };
const BAY_LOOK: Record<LifePlan["theme"], string> = { soccer: "a service box under the stand", christmas: "a snowbank", fantasy: "a rocky outcrop", town: "a garden shed", general: "a rock" };

type Rect = { x: number; y: number; w: number; d: number };

export function fitKit(model: Model, nodes: LifeNode[], intent: KitIntent, theme: LifePlan["theme"]) {
  const notes: string[] = [];
  const problems: string[] = [];
  const fits: BoardFit[] = [];
  const steps: LifeStep[] = [];
  const bricks = new Map<string, BrickLine>();
  const addBrick = (part: string, name: string, color: string, qty: number, why: string) => {
    if (qty <= 0) return;
    const k = `${part}|${color}|${why}`;
    const b = bricks.get(k);
    if (b) b.qty += qty;
    else bricks.set(k, { part, name, color, qty, why });
  };

  // ---- what is solid: bricks by layer, placed parts by footprint
  const cells = new Set<string>();
  const extrasAt: { r: Rect; z0: number; z1: number }[] = [];
  for (const e of model.elements) for (let i = 0; i < e.w; i++) for (let j = 0; j < e.d; j++) cells.add(`${e.x + i},${e.y + j},${e.z}`);
  for (const e of model.extras ?? []) {
    const [w, d] = footprint(e);
    extrasAt.push({ r: { x: e.x, y: e.y, w, d }, z0: e.z, z1: e.z + 3 });
  }
  const maxZ = Math.max(0, ...model.elements.map((e) => e.z));
  const solid = (x: number, y: number, zb: number) => cells.has(`${x},${y},${zb}`);
  const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
  const W = model.baseplate ? model.baseplate.size : model.dims.x, D = model.baseplate ? model.baseplate.size : model.dims.y;
  const taken: Rect[] = []; // bays already placed

  /** A covered hollow at floor level inside `zone`, at least `need` big. */
  function inside(zone: Rect, need: { w: number; d: number; h: number }): Rect | null {
    const layers = Math.ceil(need.h / 3);
    for (const [w, d] of [[need.w, need.d], [need.d, need.w]])
      for (let y = zone.y + 1; y + d <= zone.y + zone.d - 1; y++)
        for (let x = zone.x + 1; x + w <= zone.x + zone.w - 1; x++) {
          const r = { x, y, w, d };
          if (taken.some((t) => overlaps(t, r))) continue;
          if (extrasAt.some((e) => e.z0 < need.h && overlaps(e.r, r))) continue;
          let ok = true;
          for (let i = 0; i < w && ok; i++)
            for (let j = 0; j < d && ok; j++) {
              for (let zb = 0; zb < layers && ok; zb++) if (solid(x + i, y + j, zb)) ok = false;
              let roof = false;
              for (let zb = layers; zb <= maxZ && !roof; zb++) roof = solid(x + i, y + j, zb);
              if (!roof) ok = false;
            }
          // walls round it: the hollow must be closed on at least 3 sides at the bottom layer
          if (ok) {
            const side = (xs: number[], ys: number[]) => xs.some((xx) => ys.some((yy) => solid(xx, yy, 0)));
            const range = (a: number, n: number) => Array.from({ length: n }, (_, k) => a + k);
            const closed = [side([x - 1], range(y, d)), side([x + w], range(y, d)), side(range(x, w), [y - 1]), side(range(x, w), [y + d])].filter(Boolean).length;
            if (closed >= 3) return r;
          }
        }
    return null;
  }

  /** Free baseplate space (nothing standing on it) for a box `w x d`, nearest to `near`. */
  function freeSpot(w: number, d: number, near: { x: number; y: number }): Rect | null {
    let best: { r: Rect; dist: number } | null = null;
    for (const [ww, dd] of [[w, d], [d, w]])
      for (let y = 0; y + dd <= D; y++)
        for (let x = 0; x + ww <= W; x++) {
          const r = { x, y, w: ww, d: dd };
          if (taken.some((t) => overlaps(t, r)) || extrasAt.some((e) => e.z0 < 3 && overlaps(e.r, r))) continue;
          let free = true;
          for (let i = 0; i < ww && free; i++) for (let j = 0; j < dd && free; j++) if (solid(x + i, y + j, 0)) free = false;
          if (!free) continue;
          const dist = Math.abs(x + ww / 2 - near.x) + Math.abs(y + dd / 2 - near.y);
          if (!best || dist < best.dist) best = { r, dist };
        }
    return best?.r ?? null;
  }

  /** Brick walls one stud thick round a w x d inside, `courses` bricks high, plus a plate lid. */
  function boxBricks(w: number, d: number, courses: number, color: string, why: string) {
    const sides = [w + 2, w + 2, d, d]; // the long sides cover the corners
    const lens: [number, string, string][] = [[8, "3008", "Brick 1 x 8"], [6, "3009", "Brick 1 x 6"], [4, "3010", "Brick 1 x 4"], [2, "3004", "Brick 1 x 2"], [1, "3005", "Brick 1 x 1"]];
    for (let c = 0; c < courses; c++)
      for (let s of sides)
        for (const [n, part, name] of lens)
          while (s >= n) {
            addBrick(part, name, color, 1, why);
            s -= n;
          }
    // lid: 6 x 6 plates, then 2 x 4 plates over the rest (a few may overlap)
    const W2 = w + 2, D2 = d + 2;
    const six = Math.floor(W2 / 6) * Math.floor(D2 / 6);
    const rest = W2 * D2 - six * 36;
    addBrick("3958", "Plate 6 x 6", color, six, why);
    addBrick("3020", "Plate 2 x 4", color, Math.ceil(rest / 8), why);
  }

  nodes.forEach((n, idx) => {
    const need = baySize(n);
    const zone = n.zone ? model.zones?.find((z) => z.g === n.zone) : null;
    let bay: Bay | null = null;
    if (n.kind === "roller") {
      const x = Math.max(0, Math.min(W - ROLLER.w, n.at.x - ROLLER.w / 2)), y = Math.max(0, Math.min(D - ROLLER.d, n.at.y - ROLLER.d / 2));
      const carriage = n.ports.some((p) => p.name === "carriage");
      bay = carriage
        ? { kind: "roller", x, y, ...ROLLER, z: 12, where: "In a carriage box under the sleigh that rides the track loop: the drive servo, the power bank and the board", reach: "Lift the sleigh off the carriage" }
        : { kind: "roller", x, y, z: 0, ...ROLLER, where: `In a Roller base (${ROLLER.w} x ${ROLLER.d} studs, 4 bricks tall): two wheel servos, the power bank and the board, with ${n.label.toLowerCase().startsWith("striker") || n.label.toLowerCase().startsWith("rival") ? "the player" : "the model"} built on its top plate`, reach: "Lift the top plate off; the bank's button faces the back" };
      boxBricks(ROLLER.w - 2, ROLLER.d - 2, 4, "dark gray", "Roller base");
      addBrick("4032", "Round plate 2 x 2 with axle hole (smooth skid at the back)", "light gray", 1, "Roller base");
      const zoneW = zone ? zone.x1 - zone.x0 : model.dims.x, zoneD = zone ? zone.y1 - zone.y0 : model.dims.y;
      if (zoneW < ROLLER.w - 2 || zoneD < ROLLER.d - 2) notes.push(`${n.label}: the Roller base is ${ROLLER.w} x ${ROLLER.d} studs, bigger than the model, so the model rides on top of it like a float.`);
    } else {
      const area = zone ? { x: zone.x0, y: zone.y0, w: zone.x1 - zone.x0, d: zone.y1 - zone.y0 } : { x: 0, y: 0, w: model.dims.x, d: model.dims.y };
      const hollow = inside(area, need);
      if (hollow) bay = { kind: "inside", ...hollow, z: 0, h: need.h, where: `Inside ${zone?.label ?? model.title}, on the floor`, reach: "Lift the roof off" };
      else if (model.baseplate) {
        const spot = freeSpot(need.w + 2, need.d + 2, n.at);
        if (spot) {
          const courses = Math.ceil(need.h / 3);
          bay = { kind: "plinth", ...spot, z: 0, h: courses * 3 + 1, where: `In a hidden bay built as ${BAY_LOOK[theme]} (${spot.w} x ${spot.d} studs) ${zone ? `beside ${zone.label}` : "on the baseplate"}`, reach: "Lift the lid off" };
          boxBricks(spot.w - 2, spot.d - 2, courses, BAY_COLOR[theme], `Hidden bay for ${n.id}`);
        }
      }
      if (!bay) {
        const w = Math.max(need.w + 2, model.dims.x), d = Math.max(need.d + 2, model.dims.y), courses = Math.ceil(need.h / 3);
        bay = { kind: "stand", x: 0, y: 0, z: -(courses * 3 + 1), w, d, h: courses * 3 + 1, where: `In a hollow display stand under the model (${w} x ${d} studs, ${courses} bricks tall)`, reach: "Open the hatch at the back of the stand" };
        boxBricks(w - 2, d - 2, courses, BAY_COLOR[theme], `Display stand for ${n.id}`);
      }
    }
    taken.push({ x: bay.x, y: bay.y, w: bay.w, d: bay.d });
    const boardAt = { x: bay.x + bay.w / 2, y: bay.y + bay.d / 2, z: bay.z + bay.h - BOARD.h };

    const parts: PartFit[] = n.ports.map((p) => {
      const at = p.at ?? { x: n.at.x, y: n.at.y, z: 0 };
      const cm = wireCm(boardAt, at);
      const mount = MOUNT[p.part];
      for (const mp of mount?.parts ?? []) addBrick(mp.part, mp.name, mp.part === "3068b" ? "light gray" : mp.part === "3700" ? "dark gray" : "black", mp.qty, "Holds the electronics");
      let cable: string;
      if (p.kind === "motor" || p.kind === "servo") cable = cm <= 20 ? "its own 20 cm lead" : cm <= LIMITS.reachCm ? "its lead + a 30 cm servo extension" : cm <= LIMITS.reachCm + 30 ? "its lead + two 30 cm servo extensions" : "too far for two extensions";
      else if (p.kind === "leds") cable = `3 jumper wires (${cm} cm)`;
      else if (p.kind === "beam") cable = `2 jumpers to the sender, 3 to the receiver (${cm} cm)`;
      else if (p.kind === "display") cable = `4 jumper wires (${cm} cm)`;
      else if (p.kind === "sound") cable = "the MP3 player sits on the breadboard; 2 speaker wires";
      else cable = `${p.kind === "touch" || p.kind === "button" ? 1 : 3} jumper wire${p.kind === "touch" || p.kind === "button" ? "" : "s"} (${cm} cm)`;
      if (cm > LIMITS.reachCm + 30) problems.push(`${n.id}.${p.name} is ${cm} cm from its board: too far.`);
      if (p.part === "mist" && Math.abs(at.x - boardAt.x) + Math.abs(at.y - boardAt.y) < 4 && bay!.kind !== "stand") notes.push(`${n.label}: keep the mist module's water pot at least 4 studs from the board.`);
      return { port: p.name, module: ELEC[p.part].name, at, size: SIZE[p.part] ?? null, mount: mount?.how ?? "", cable, cableCm: cm };
    });
    const mA = boardMa(n);
    fits.push({ node: n.id, bay, parts, mA, power: n.kind === "heart" ? "USB charger, 5 V 2 A" : `Power bank, 2 A (about ${Math.max(1, Math.round((5000 * 0.6) / Math.max(150, mA * 0.4) * 10) / 10)} hours of play)` });

    // ---- build steps for this board, slotted into the booklet
    const stepLabels = model.stepLabels ?? [];
    let afterStep = model.steps.length; // default: at the end
    if (bay.kind === "roller" || bay.kind === "stand") afterStep = 0;
    else if (bay.kind === "inside" && zone) {
      const mine = model.steps.map((s, i) => ({ s, i })).filter(({ i }) => stepLabels[i] === zone.label);
      const roofAt = mine.find(({ s }) => s.some((ei) => (model.elements[ei]?.z ?? 0) >= Math.ceil(bay!.h / 3)));
      afterStep = roofAt ? roofAt.i : mine.length ? mine[mine.length - 1].i + 1 : model.steps.length;
    } else if (zone) {
      const last = stepLabels.lastIndexOf(zone.label);
      if (last >= 0) afterStep = last + 1;
    }
    const lines: string[] = [];
    if (bay.kind === "roller") lines.push("Build the Roller base: a box of bricks 14 x 14 studs, 4 bricks tall. Clip a wheel servo on each side with 2 Technic pins, push a wheel onto each servo's axle, and the smooth round plate under the back as a skid.");
    if (bay.kind === "plinth") lines.push(`Build ${BAY_LOOK[theme]} on the baseplate at stud ${bay.x + 1}, ${bay.y + 1}: walls ${Math.ceil(need.h / 3)} bricks high round a ${bay.w - 2} x ${bay.d - 2} space. Leave one 1 x 1 gap at the bottom of the wall facing the model for the wires.`);
    if (bay.kind === "stand") lines.push(`Build the display stand: walls ${Math.ceil(need.h / 3)} bricks high round a ${bay.w - 2} x ${bay.d - 2} space, a 2-stud hatch at the back, plates on top. The model is built on top of it.`);
    if (n.kind === "heart") lines.push("Lay the board (on its breadboard) in the bay with its USB-C port facing the gap. The Heart runs off a USB charger: its cable leaves through the gap at the back.");
    else lines.push("Lay the power bank in the bay with its button facing the way you'll open it, then the board on its breadboard on top. Plug the bank's short USB-C cable into the board.");
    for (const p of n.ports) {
      const f = parts.find((x) => x.port === p.name)!;
      lines.push(`${p.does}: ${f.mount ? f.mount.replace(/\.$/, "") + ". " : ""}Wire to ${p.pin} with ${f.cable}.`);
    }
    lines.push(`Load the firmware with WAKU_NODE ${idx} (${n.id}). Power on: ${n.kind === "heart" ? "it makes the WAKU-HEART Wi-Fi" : "the Heart's phone page lists it within a second"}.`);
    steps.push({ afterStep, node: n.id, title: `Bring it to life: ${n.label}`, lines });
  });

  if (intent.body === "vehicle" && nodes.every((n) => n.kind !== "roller") && intent.abilities.includes("drive")) problems.push("It should drive but no part has wheels.");
  return { fits, steps: steps.sort((a, b) => a.afterStep - b.afterStep), bricks: [...bricks.values()], notes, problems };
}
