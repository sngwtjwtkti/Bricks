/**
 * The order-to-box production line: the stations every order passes through, the checklist each
 * order gets (with one flash and one test step per electronic part), how a kit splits into numbered
 * bags, and how many people and hours the line needs at 10, 100 and 1,000 kits a month.
 *
 * Times are our own working estimates (labelled), to be replaced by measured times once the bench
 * has packed its first 20 kits; the production board shows the measured ones next to them.
 */
import type { LifePlan } from "../life/plan";
import type { Model } from "../engine/build";

export type StationId = "lock" | "bom" | "pick" | "bag" | "flash" | "test" | "pack" | "label" | "ship";

export interface Station {
  id: StationId;
  name: string;
  does: string;
  who: string;
  minutes: { perKit: number; perHundredPieces?: number; perNode?: number };
}

export const STATIONS: Station[] = [
  { id: "lock", name: "Design lock", does: "Check the design in the studio (stable, no blocked names), approve it. The order's version is frozen from here", who: "Ops lead", minutes: { perKit: 3 } },
  { id: "bom", name: "Parts list", does: "Freeze the bricks list and the electronics plan; reserve stock; anything missing goes on a supplier order", who: "Ops lead", minutes: { perKit: 1 } },
  { id: "pick", name: "Pick", does: "Pick bricks from the shelves by part and colour (or receive the supplier's picked parts) and the electronics for each part", who: "Picker", minutes: { perKit: 4, perHundredPieces: 3 } },
  { id: "bag", name: "Bag", does: "Count bricks into numbered bags that follow the booklet, plus a small spares bag", who: "Picker", minutes: { perKit: 2, perHundredPieces: 2 } },
  { id: "flash", name: "Load the code", does: "Plug each board into the flashing station, load the order's firmware with its part number, write the board ID on the label", who: "Bench tech", minutes: { perKit: 1, perNode: 2 } },
  { id: "test", name: "Bench test", does: "On the test jig: every motor turns both ways, every servo sweeps, every light shows red, green, blue, every sensor triggers, radio finds the Heart", who: "Bench tech", minutes: { perKit: 2, perNode: 2 } },
  { id: "pack", name: "Pack", does: "Box: brick bags, printed booklet, one pouch per part (labelled with its name), cables, microSD with the sounds, pairing card with the kit Wi-Fi QR", who: "Packer", minutes: { perKit: 5 } },
  { id: "label", name: "Weigh and label", does: "Weigh, print the shipping label and the customs form (toys with lithium batteries in them), photo of the open box for the record", who: "Packer", minutes: { perKit: 2 } },
  { id: "ship", name: "Hand over", does: "Carrier pickup, tracking number into the order, the customer gets the shipped email", who: "Packer", minutes: { perKit: 0.5 } },
];

export interface CheckStep {
  key: string; // unique per order, stored in production_steps
  station: StationId;
  label: string;
  detail?: string;
}

/** Numbered bags: follow the booklet's steps, about 80 pieces a bag, never splitting a step. */
export function bagPlan(model: Pick<Model, "steps" | "stepExtras" | "stepLabels" | "baseplate">, capPieces = 80) {
  const bags: { bag: number; fromStep: number; toStep: number; pieces: number }[] = [];
  let cur: (typeof bags)[number] | null = null;
  model.steps.forEach((ids, i) => {
    const n = ids.length + (model.stepExtras?.[i]?.length ?? 0);
    if (!cur || cur.pieces + n > capPieces) {
      cur = { bag: bags.length + 1, fromStep: i + 1, toStep: i + 1, pieces: 0 };
      bags.push(cur);
    }
    cur.toStep = i + 1;
    cur.pieces += n;
  });
  return bags;
}

/** Every step this order goes through, in order. */
export function checklistFor(input: { pieces: number; bags: number; life: Pick<LifePlan, "nodes"> | null; country: string }): CheckStep[] {
  const s: CheckStep[] = [
    { key: "lock", station: "lock", label: "Design checked and approved, version locked" },
    { key: "bom", station: "bom", label: "Parts list frozen and stock reserved", detail: "Missing parts go on a draft supplier order (Purchasing)" },
    { key: "pick_bricks", station: "pick", label: `Bricks picked (${input.pieces} pieces)` },
    { key: "bag", station: "bag", label: `Bricks counted into ${input.bags} numbered bag${input.bags === 1 ? "" : "s"} + spares bag` },
  ];
  if (input.life) {
    s.push({ key: "pick_electronics", station: "pick", label: "Electronics picked for every part (see list)" });
    input.life.nodes.forEach((n, i) => {
      s.push({ key: `flash_${i}`, station: "flash", label: `Code loaded: WAKU_NODE ${i}, ${n.label}`, detail: `Radio name ${n.id}. Write the board ID on its label.` });
      s.push({ key: `test_${i}`, station: "test", label: `Bench test passed: ${n.label}`, detail: n.ports.length ? n.ports.map((p) => `${p.pin} ${p.does}`).join(" · ") : "Heart: phone connects, page shows every part" });
    });
    s.push({ key: "test_all", station: "test", label: "Whole set test: every part joins the Heart, phone controls work" });
  }
  s.push(
    { key: "booklet", station: "pack", label: "Booklet printed and checked against the order number" },
    { key: "pack", station: "pack", label: input.life ? "Packed: bags, booklet, one labelled pouch per part, cables, microSD, pairing card (any battery at storage charge)" : "Packed: bags, booklet, card" },
    { key: "label", station: "label", label: input.country === "US" ? "Weighed and labelled" : "Weighed, labelled, customs form attached", detail: input.life ? "Lithium batteries packed in equipment: battery mark on the box" : undefined },
    { key: "ship", station: "ship", label: "Handed to the carrier, tracking entered" },
  );
  return s;
}

/** Minutes of bench work for one kit at a station mix. */
export function kitMinutes(pieces: number, nodes: number) {
  return STATIONS.reduce((t, st) => t + st.minutes.perKit + (st.minutes.perHundredPieces ?? 0) * (pieces / 100) + (st.minutes.perNode ?? 0) * nodes, 0);
}

export interface Capacity {
  kitsPerMonth: number;
  minutesPerKit: number;
  hoursPerMonth: number;
  people: string;
  setup: string;
  fulfilment: string;
  buying: string;
}

/** Staffing at 10 / 100 / 1,000 kits a month. Assumes a 500-piece kit, 3 electronic parts on half of them. */
export function capacityPlan(): Capacity[] {
  const brickOnly = kitMinutes(500, 0);
  const alive = kitMinutes(500, 3);
  const avg = (brickOnly + alive) / 2;
  const h = (k: number, eff: number) => Math.round((k * avg * eff) / 60);
  return [
    { kitsPerMonth: 10, minutesPerKit: Math.round(avg), hoursPerMonth: h(10, 1), people: "Dave, a few evenings a month", setup: "A table, part bins, a laptop for flashing, a phone as the test controller", fulfilment: "Dropship bricks (BuyMeBricks/Webrick) to us; we add electronics, pack and post from Israel", buying: "Electronics at shop prices in small packs; bricks per order" },
    { kitsPerMonth: 100, minutesPerKit: Math.round(avg * 0.8), hoursPerMonth: h(100, 0.8), people: "1 part-time packer/bench tech (about 2 days a week)", setup: "Shelves for the 200 most used part/colour pairs, a 4-port flashing hub, a test jig with every port type, label printer and scale", fulfilment: "Own bench; courier pickup (DHL/UPS) for abroad, Israel Post/HFD at home", buying: "Monthly bulk bricks (Gobricks), XIAO by the 100, carrier boards from JLCPCB, Geekservo trade account" },
    { kitsPerMonth: 1000, minutesPerKit: Math.round(avg * 0.55), hoursPerMonth: h(1000, 0.55), people: "Ops lead + 3 full-time (picker, bench tech, packer); a second shift at holiday peaks", setup: "Pick-to-light shelves, an 8-port flashing station run by a script, 2 test jigs, bagging scale that counts by weight, thermal label printer", fulfilment: "Bench near a 3PL; ready-made shop sets stocked at a US/EU 3PL (ShipBob/ShipMonk)", buying: "Core boards by the 1,000 from JLCPCB, OEM servos and LiPos with shipping papers, bricks by the kg by sea, printed boxes by the 2,000" },
  ];
}

/** Firmware version the bench flashes: the site's own commit (the firmware lives in the same repo). */
export function benchFirmware() {
  return (process.env.VERCEL_GIT_COMMIT_SHA || "dev").slice(0, 7);
}
