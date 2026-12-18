/**
 * The physical side of the electronics: how big each module is in brick units, how it mounts on
 * bricks, which XIAO pins can do what, and where each pin sits on the half breadboard.
 *
 * Units: studs across (1 stud = 8 mm) and plates up (1 plate = 3.2 mm, 3 plates = 1 brick).
 * Sizes are the module's outside size plus a little room for its wires, rounded UP to whole studs and
 * plates. They come from the typical module datasheets and the parts bought for the Kickoff prototype;
 * ASSUMPTION: check each one against the real part before the first production run.
 */
import type { ElecId, PortKind } from "./catalog";

export const MM_PER_STUD = 8;
export const MM_PER_PLATE = 3.2;

export interface Size { w: number; d: number; h: number }
export interface Mount { how: string; parts: { part: string; name: string; qty: number }[] }

/** Outside size of each module in studs x studs x plates. */
export const SIZE: Partial<Record<ElecId, Size>> = {
  board: { w: 11, d: 7, h: 6 }, // XIAO on a 400-hole half breadboard (83 x 55 mm), wires on top
  power_bank: { w: 12, d: 8, h: 5 }, // about 92 x 62 x 16 mm
  servo_cont: { w: 5, d: 3, h: 9 }, // Geekservo-style, about 40 x 20 x 26 mm with its lugs
  servo_pos: { w: 5, d: 3, h: 9 },
  gearmotor: { w: 4, d: 2, h: 4 },
  linear_servo: { w: 4, d: 1, h: 3 },
  solenoid: { w: 3, d: 2, h: 4 },
  magnet: { w: 3, d: 3, h: 5 },
  led_ring: { w: 5, d: 5, h: 1 },
  led_matrix: { w: 8, d: 8, h: 1 },
  lamp: { w: 1, d: 1, h: 3 },
  speaker: { w: 5, d: 5, h: 3 }, // 40 mm speaker; its MP3 player sits on the breadboard
  oled: { w: 4, d: 4, h: 2 },
  mist: { w: 4, d: 4, h: 6 }, // disc, driver board and a small water pot with a sponge
  fan: { w: 4, d: 4, h: 4 },
  rumble: { w: 2, d: 2, h: 1 },
  beam: { w: 1, d: 2, h: 3 }, // each half: a 3 mm sensor in a Technic brick hole
  button: { w: 2, d: 2, h: 3 },
  touch: { w: 2, d: 2, h: 1 },
  tilt: { w: 1, d: 2, h: 3 },
  hall: { w: 1, d: 2, h: 1 },
  light_sensor: { w: 1, d: 2, h: 3 },
};

/** LED strip: 60 LEDs per metre is one LED every 16.7 mm, about every 2 studs. */
export const STUDS_PER_LED = 2;

const TECH_PIN = { part: "2780", name: "Technic pin with friction", qty: 2 };
const AXLE_4 = { part: "3705", name: "Technic axle 4", qty: 1 };
const TECH_BRICK = { part: "3700", name: "Technic brick 1 x 2 with hole", qty: 1 };

/** How each module is held by bricks: no glue, no screws. */
export const MOUNT: Partial<Record<ElecId, Mount>> = {
  servo_cont: { how: "Clips on with 2 Technic pins through its side lugs; its cross-axle output turns the wheel or turntable.", parts: [TECH_PIN, AXLE_4] },
  servo_pos: { how: "Clips on with 2 Technic pins; a 4-long cross axle from its output becomes the hinge of the door, wing, leg or flag.", parts: [TECH_PIN, AXLE_4] },
  linear_servo: { how: "Lies in a 1-stud channel between two 1 x 4 bricks; its rod pushes a tile up.", parts: [] },
  solenoid: { how: "Sits in a 2 x 3 pocket of bricks with its plunger out through a Technic brick hole.", parts: [TECH_BRICK] },
  magnet: { how: "Sits face-down in a 3 x 3 pocket under a single plate, so it grips through the plate.", parts: [] },
  led_ring: { how: "Lies under transparent round tiles or plates.", parts: [] },
  led_matrix: { how: "Lies behind a wall of transparent 1 x 1 bricks or tiles.", parts: [] },
  lamp: { how: "Pushes into a Technic brick hole from behind.", parts: [TECH_BRICK] },
  speaker: { how: "Faces out through a grille of 1 x 1 bricks with gaps between them.", parts: [] },
  oled: { how: "Sits in a 4 x 4 window frame of 1 x 1 bricks, screen facing out.", parts: [] },
  mist: { how: "Stands on its water pot below a gap in the roof or chimney. Keep it at least 4 studs from the board.", parts: [] },
  fan: { how: "Stands in a 4 x 4 pocket of bricks with an open front.", parts: [] },
  rumble: { how: "Presses flat under a plate in the floor.", parts: [] },
  beam: { how: "Each half pushes into a Technic brick hole, facing the other across the gap.", parts: [{ ...TECH_BRICK, qty: 2 }] },
  button: { how: "Sits in a 2 x 2 pocket with its cap just above a hole in the plate over it.", parts: [] },
  touch: { how: "Copper tape round a 2 x 2 tile (or any metal-look part), its wire runs down a gap.", parts: [{ part: "3068b", name: "Tile 2 x 2", qty: 1 }] },
  tilt: { how: "Stands in a 1 x 2 pocket, upright.", parts: [] },
  hall: { how: "Lies flat under the spot where a figure with a magnet stops.", parts: [] },
  light_sensor: { how: "Looks out through a Technic brick hole.", parts: [TECH_BRICK] },
  led_strip: { how: "Sticks behind transparent windows or inside the part with its own tape; 2 studs per LED.", parts: [] },
  board: { how: "The breadboard's sticky back holds it to a plate in the bay.", parts: [] },
  power_bank: { how: "Lies flat in the bay; its button faces the hatch.", parts: [] },
};

/** XIAO ESP32S3 pins the WAKU firmware may give out (D6/D7 stay free for the serial port). */
export const PINS = ["D0", "D1", "D2", "D3", "D4", "D5", "D8", "D9", "D10"] as const;
export type Pin = (typeof PINS)[number];

/** What a board can hold (from the firmware and the ESP32-S3). */
export const LIMITS = {
  ports: 9, // one per free pin (firmware MAX_PORTS is 10)
  pwm: 8, // motors, servos and dimmable lights share the chip's 8 PWM channels (LEDC)
  strips: 4, // LED strips each take one of the chip's 4 RMT transmit channels
  displays: 1, // one I2C screen, fixed on D4 (SDA) and D5 (SCL)
  sound: 1, // one MP3 player (Serial1)
  mA: 1800, // a 2 A power bank or charger, with room to spare
  reachCm: 45, // longest wire from the board to a part: 15 cm lead + 30 cm extension (75 with two)
} as const;

export const PWM_KINDS: PortKind[] = ["motor", "servo", "light"];

/**
 * Where each pin is on the 400-hole half breadboard, with the board's USB-C facing left (same layout
 * as the Kickoff wiring page): top row of pins in row c, bottom row in row g, columns 3 to 9.
 * Plug a wire into the free hole in the same column: rows a/b above, rows h/i/j below.
 */
export const HOLE: Record<string, string> = {
  D0: "j3", D1: "j4", D2: "j5", D3: "j6", D4: "j7", D5: "j8", D6: "j9",
  "5V": "b3", GND: "b4", "3V3": "a5", D10: "a6", D9: "a7", D8: "a8", D7: "a9",
};

/** Wire colours used in every picture and step. */
export const WIRE = { "5V": "red", GND: "black", "3V3": "orange", signal: "white" } as const;

/** Estimated current of one port at work (mA), for the power check. */
export function portMa(kind: PortKind, part: ElecId, count = 0, perLed = 20): number {
  if (kind === "leds") return Math.round((count || 1) * perLed * 0.5); // the firmware runs LEDs at ~35 % brightness
  const table: Partial<Record<ElecId, number>> = { servo_cont: 250, servo_pos: 250, gearmotor: 200, linear_servo: 200, solenoid: 600, magnet: 300, speaker: 200, oled: 25, mist: 300, fan: 100, rumble: 80, beam: 20, light_sensor: 5, hall: 5, lamp: 15 };
  return table[part] ?? 0;
}
