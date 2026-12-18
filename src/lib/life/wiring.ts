/**
 * Wiring: every wire of every board, hole by hole on the half breadboard, in the same layout and
 * colours as the Kickoff wiring page (board USB-C to the left, pins in rows c and g, columns 3 to 9).
 *
 * Rails: the TOP + rail is 5 V (jumper from b3), the BOTTOM + rail is 3.3 V (jumper from a5), both
 * − rails are ground (jumpers from b4). 5 V goes to motors, servos, LED strips, the MP3 player and
 * beam senders; 3.3 V goes to beam receivers, the screen and the small sensor modules, so no signal
 * can ever put 5 V on a board pin.
 */
import { ELEC } from "./catalog";
import { HOLE, LIMITS, WIRE } from "./hardware";
import { boardMa } from "./kit";
import type { BoardFit } from "./fit";
import type { LifeNode } from "./plan";

export interface WireRun {
  port: string;
  module: string;
  wires: { from: string; to: string; colour: string }[];
  note?: string;
}
export interface BoardWiring { node: string; setup: string[]; runs: WireRun[]; mA: number; checks: string[] }

const SIG = (pin: string) => `${pin} (hole ${HOLE[pin] ?? pin})`;

export function wireKit(nodes: LifeNode[], fits: BoardFit[]) {
  const notes: string[] = [];
  const problems: string[] = [];
  const boards: BoardWiring[] = nodes.map((n) => {
    const fit = fits.find((f) => f.node === n.id);
    const setup = [
      "Board: press the XIAO into the half breadboard, USB-C to the left, top pins in row c, bottom pins in row g, columns 3 to 9.",
      `Red jumper b3 (5V) → top + rail. Black jumper b4 (GND) → top − rail.`,
    ];
    const needs3v3 = n.ports.some((p) => ["beam", "display", "analog"].includes(p.kind) || p.part === "hall");
    if (needs3v3) setup.push("Orange jumper a5 (3V3) → bottom + rail. Black jumper from the top − rail → bottom − rail. The bottom + rail is now 3.3 V.");
    if (n.ports.some((p) => p.kind === "motor" || p.kind === "servo" || p.kind === "switch")) setup.push("Capacitor 1000 µF across the top rails: long leg in +, short leg (striped side) in −.");
    if (n.ports.some((p) => p.kind === "leds")) setup.push("Diode 1N4001: from the top + rail to a free row; that row is the LED strips' 5 V (the stripe points away from the rail).");
    setup.push(n.kind === "heart" ? "Power: USB-C cable from a 5 V 2 A phone charger into the board." : "Power: the power bank's USB-C cable into the board.");

    const runs: WireRun[] = n.ports.map((p) => {
      const sig = SIG(p.pin);
      const plus5 = "top + rail (5 V)", plus3 = "bottom + rail (3.3 V)", gnd = "a − rail (GND)";
      const name = ELEC[p.part].name;
      switch (p.kind) {
        case "motor":
        case "servo":
          return { port: p.name, module: name, wires: [{ from: "servo signal (orange or yellow)", to: sig, colour: "orange" }, { from: "servo + (red)", to: plus5, colour: WIRE["5V"] }, { from: "servo − (brown or black)", to: gnd, colour: "brown" }], note: p.part === "linear_servo" ? "Same three wires as a servo." : undefined };
        case "switch":
          return { port: p.name, module: name, wires: [{ from: "driver IN", to: sig, colour: WIRE.signal }, { from: "driver V+ / VCC", to: plus5, colour: WIRE["5V"] }, { from: "driver GND", to: gnd, colour: WIRE.GND }], note: p.part === "mist" ? "Run the mist module through a MOSFET switch module like the others; fill its pot with tap water only." : "The firmware switches it off by itself after 4 seconds." };
        case "light":
          return { port: p.name, module: name, wires: p.part === "lamp" ? [{ from: "LED long leg (with its resistor)", to: sig, colour: WIRE.signal }, { from: "LED short leg", to: gnd, colour: WIRE.GND }] : [{ from: "MOSFET module IN", to: sig, colour: WIRE.signal }, { from: "MOSFET V+", to: plus5, colour: WIRE["5V"] }, { from: "MOSFET GND", to: gnd, colour: WIRE.GND }, { from: "fan + and −", to: "MOSFET module OUT + and −", colour: "red/black" }] };
        case "leds":
          return { port: p.name, module: `${name} (${p.count ?? 1} LED${p.count === 1 ? "" : "s"})`, wires: [{ from: "strip DIN (green or white)", to: `${sig} through a 330 Ω resistor`, colour: "green" }, { from: "strip 5V (red)", to: "the diode's row (about 4.3 V)", colour: WIRE["5V"] }, { from: "strip GND (white or black)", to: gnd, colour: WIRE.GND }], note: (p.count ?? 1) > 1 ? `Cut the strip after LED ${p.count} at the copper pads; join pieces with 3-pin clip connectors, no soldering.` : undefined };
        case "beam":
          return { port: p.name, module: name, wires: [{ from: "receiver signal (white)", to: sig, colour: WIRE.signal }, { from: "receiver red", to: plus3, colour: WIRE["3V3"] }, { from: "receiver black", to: gnd, colour: WIRE.GND }, { from: "sender red", to: plus5, colour: WIRE["5V"] }, { from: "sender black", to: gnd, colour: WIRE.GND }], note: "Point the sender straight at the receiver across the gap." };
        case "button":
          return p.part === "hall"
            ? { port: p.name, module: name, wires: [{ from: "module OUT", to: sig, colour: WIRE.signal }, { from: "module VCC", to: plus3, colour: WIRE["3V3"] }, { from: "module GND", to: gnd, colour: WIRE.GND }] }
            : { port: p.name, module: name, wires: [{ from: "one leg", to: sig, colour: WIRE.signal }, { from: "other leg", to: gnd, colour: WIRE.GND }] };
        case "touch":
          return { port: p.name, module: name, wires: [{ from: "copper tape (or the metal part)", to: sig, colour: WIRE.signal }], note: "One wire only. Pins D0 to D3 and D8 to D10 can sense touch." };
        case "analog":
          return { port: p.name, module: name, wires: [{ from: "module AO", to: sig, colour: WIRE.signal }, { from: "module VCC", to: plus3, colour: WIRE["3V3"] }, { from: "module GND", to: gnd, colour: WIRE.GND }] };
        case "display":
          return { port: p.name, module: name, wires: [{ from: "screen SDA", to: SIG("D4"), colour: "blue" }, { from: "screen SCL", to: SIG("D5"), colour: "yellow" }, { from: "screen VCC", to: plus3, colour: WIRE["3V3"] }, { from: "screen GND", to: gnd, colour: WIRE.GND }] };
        case "sound":
          return { port: p.name, module: name, wires: [{ from: "MP3 player RX", to: `${sig} through a 1 kΩ resistor`, colour: WIRE.signal }, { from: "MP3 player VCC", to: plus5, colour: WIRE["5V"] }, { from: "MP3 player GND", to: gnd, colour: WIRE.GND }, { from: "speaker wires", to: "MP3 player SPK1 and SPK2", colour: "red/black" }], note: "Press the MP3 player into the far end of the breadboard. The microSD card holds 0001.mp3 ... 0012.mp3." };
      }
    });

    const mA = boardMa(n);
    const checks: string[] = [];
    if (mA > LIMITS.mA) problems.push(`${n.id} needs about ${mA} mA, over a 2 A supply.`);
    else checks.push(`Power: about ${mA} mA at full show, under the ${n.kind === "heart" ? "charger's" : "power bank's"} 2 A.`);
    const pins = n.ports.map((p) => p.pin).concat(n.ports.some((p) => p.kind === "display") ? ["D5"] : []);
    if (new Set(pins).size !== pins.length) problems.push(`${n.id}: two parts on one pin.`);
    else checks.push(`Pins: ${n.ports.length} part${n.ports.length === 1 ? "" : "s"} on ${pins.length} of 9 free pins.`);
    if (n.ports.some((p) => p.kind === "touch" && (p.pin === "D4" || p.pin === "D5"))) problems.push(`${n.id}: a touch pad is on D4/D5, which can't sense touch here.`);
    const far = fit?.parts.filter((f) => f.cable.startsWith("too far")) ?? [];
    if (far.length) problems.push(`${n.id}: ${far.map((f) => f.port).join(", ")} too far from the board.`);
    return { node: n.id, setup, runs, mA, checks };
  });
  if (nodes.some((n) => n.ports.some((p) => p.part === "fan"))) notes.push("Fans run through a small MOSFET switch module (in the parts list).");
  return { boards, notes, problems };
}
