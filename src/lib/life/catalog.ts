/**
 * The module library: every off-the-shelf part a living set can use, grouped by what it does
 * (the primitives: rotate, travel, push, grip, light, sound, show, atmosphere, sense, power, brain).
 *
 * `port` is how the WAKU Engine firmware drives it (see firmware/waku_node/waku_ports.h); parts with
 * `port: null` are wiring, power or mechanics. `v0` says whether the v0 prototype firmware supports
 * it today; the others are on the production path and planned but not driven yet.
 *
 * Prices are typical single-unit shop prices in USD (December 2026). Check them before quoting a
 * customer; `mA` is a typical working current for the power budget.
 */
export type Primitive = "brain" | "rotate" | "push" | "grip" | "light" | "sound" | "show" | "atmosphere" | "sense" | "power" | "connect" | "mechanics";
export type PortKind = "motor" | "servo" | "switch" | "leds" | "light" | "beam" | "button" | "touch" | "analog" | "display" | "sound";

export interface ElecModule {
  name: string;
  primitive: Primitive;
  port: PortKind | null;
  usd: number;
  mA: number;
  v0: boolean;
  why: string;
  buy: string; // what to search for at an electronics shop
}

const m = (x: ElecModule) => x;

export const ELEC = {
  // brain
  board: m({ name: "Seeed XIAO ESP32S3 with headers", primitive: "brain", port: null, usd: 7.5, mA: 90, v0: true, why: "The brain of each part: radio, logic, pins", buy: "XIAO ESP32S3 pre-soldered" }),
  // rotate and travel
  servo_cont: m({ name: "Brick-compatible servo, continuous rotation", primitive: "rotate", port: "motor", usd: 10, mA: 250, v0: true, why: "Wheels, turntables, track carriages, propellers", buy: "Geekservo continuous rotation (LEGO-compatible)" }),
  gearmotor: m({ name: "N20 gear motor with encoder + driver", primitive: "rotate", port: "motor", usd: 9, mA: 200, v0: false, why: "Smaller, faster drive for the production Roller", buy: "N20 gear motor encoder 3V + DRV8833" }),
  // push, swing, lift
  servo_pos: m({ name: "Brick-compatible servo, positional", primitive: "push", port: "servo", usd: 10, mA: 250, v0: true, why: "Legs, arms, wings, doors, gates, flags, keepers, hatches", buy: "Geekservo 180° building-brick servo (positional)" }),
  linear_servo: m({ name: "Micro linear servo, 10 mm stroke", primitive: "push", port: "servo", usd: 8, mA: 200, v0: true, why: "Pistons, lifts, pop-up surprises", buy: "micro linear servo 1.5g 10mm" }),
  solenoid: m({ name: "Mini push solenoid 5 V with driver", primitive: "push", port: "switch", usd: 6, mA: 600, v0: true, why: "Kicks, launchers, quick taps", buy: "5V push pull solenoid + MOSFET module" }),
  // grip
  magnet: m({ name: "5 V electromagnet module with driver", primitive: "grip", port: "switch", usd: 7, mA: 300, v0: true, why: "Holds a steel-core ball, a gift or a cargo crate", buy: "5V electromagnet module 2.5kg" }),
  // light
  led_strip: m({ name: "Addressable LED strip, 5 V, 1 m (60 LEDs)", primitive: "light", port: "leds", usd: 12, mA: 20, v0: true, why: "Windows, eyes, fire, beacons, floodlights (mA per LED)", buy: "WS2812B 60 LED/m 5V" }),
  led_ring: m({ name: "Addressable LED ring, 12 LEDs", primitive: "light", port: "leds", usd: 4, mA: 20, v0: true, why: "Portals, wheels, spell circles (mA per LED)", buy: "WS2812 12 LED ring" }),
  led_matrix: m({ name: "Addressable LED matrix 8x8", primitive: "light", port: "leds", usd: 8, mA: 20, v0: true, why: "Faces, signs, pixel effects (mA per LED)", buy: "WS2812B 8x8 matrix" }),
  lamp: m({ name: "Dimmable LED with resistor (single colour)", primitive: "light", port: "light", usd: 0.5, mA: 15, v0: true, why: "A lamp, a lantern, a headlight", buy: "5mm LED with resistor leads" }),
  // sound
  speaker: m({ name: "MP3 player module + 3 W speaker + microSD", primitive: "sound", port: "sound", usd: 6, mA: 200, v0: true, why: "Sound from the set itself: chimes, crowds, roars", buy: "DFPlayer Mini + 3W 40mm speaker" }),
  // show
  oled: m({ name: "0.96\" OLED screen, I2C", primitive: "show", port: "display", usd: 4, mA: 25, v0: true, why: "Scoreboards, signs, faces, health bars", buy: "SSD1306 128x64 I2C OLED" }),
  // atmosphere
  mist: m({ name: "Ultrasonic mist module, 5 V (cool mist)", primitive: "atmosphere", port: "switch", usd: 5, mA: 300, v0: true, why: "Snow haze, dragon smoke, fog. Water only, no heat", buy: "5V USB ultrasonic atomizer module" }),
  fan: m({ name: "Mini 5 V fan (30 mm)", primitive: "atmosphere", port: "light", usd: 3, mA: 100, v0: true, why: "Wind, blowing snow, spinning propellers", buy: "3010 5V fan" }),
  rumble: m({ name: "Vibration motor disc with driver", primitive: "atmosphere", port: "switch", usd: 2, mA: 80, v0: true, why: "Earthquakes, volcano rumble, engine shake", buy: "coin vibration motor + transistor module" }),
  // sense
  beam: m({ name: "Infrared break-beam sensor pair", primitive: "sense", port: "beam", usd: 4, mA: 20, v0: true, why: "Goals, chimneys, finish lines, gates", buy: "IR break beam sensor 3mm" }),
  button: m({ name: "Push button (tactile)", primitive: "sense", port: "button", usd: 0.5, mA: 0, v0: true, why: "Things kids press on the set", buy: "12mm tactile push button" }),
  touch: m({ name: "Touch pad (copper tape or a metal part)", primitive: "sense", port: "touch", usd: 0.5, mA: 0, v0: true, why: "Doorbells, magic touch points, secret switches", buy: "copper foil tape" }),
  tilt: m({ name: "Tilt switch", primitive: "sense", port: "button", usd: 0.5, mA: 0, v0: true, why: "Knocked over, picked up, shaken", buy: "SW-520D tilt switch" }),
  hall: m({ name: "Magnet sensor (Hall switch)", primitive: "sense", port: "button", usd: 1, mA: 5, v0: true, why: "A figure with a magnet arrives on a spot", buy: "A3144 hall sensor module" }),
  light_sensor: m({ name: "Light sensor (photoresistor module)", primitive: "sense", port: "analog", usd: 1, mA: 5, v0: true, why: "Night mode, shadows, flashlight games", buy: "LDR photoresistor module" }),
  oid_camera: m({ name: "Position camera (reads printed dots)", primitive: "sense", port: null, usd: 4, mA: 30, v0: false, why: "Exact position on the pitch for the production Roller", buy: "OID3 position sensor" }),
  // power
  power_bank: m({ name: "Small USB power bank, about 5,000 mAh", primitive: "power", port: null, usd: 12, mA: 0, v0: true, why: "Powers one part for a play session", buy: "5000mAh power bank with low-current mode" }),
  wall_adapter: m({ name: "USB wall charger, 5 V 2 A", primitive: "power", port: null, usd: 6, mA: 0, v0: true, why: "Powers the Heart", buy: "5V 2A USB charger" }),
  lipo: m({ name: "1-cell LiPo with protection, 500 mAh", primitive: "power", port: null, usd: 5, mA: 0, v0: false, why: "Built-in battery for the production parts", buy: "503035 LiPo PCM" }),
  // connect
  breadboard: m({ name: "Half breadboard, 400 holes, with power rails", primitive: "connect", port: null, usd: 3, mA: 0, v0: true, why: "Plugs the wires together, no soldering", buy: "400 tie-point half breadboard" }),
  jumpers: m({ name: "Jumper wire pack (male-male and male-female)", primitive: "connect", port: null, usd: 5, mA: 0, v0: true, why: "All the connections", buy: "dupont jumper wires 40 pcs" }),
  usb_cable: m({ name: "Short USB-C cable", primitive: "connect", port: null, usd: 3, mA: 0, v0: true, why: "Power and loading the code", buy: "USB-C cable 30cm" }),
  servo_ext: m({ name: "Servo extension cable 30 cm", primitive: "connect", port: null, usd: 0.5, mA: 0, v0: true, why: "Reach motors far from the board", buy: "servo extension 30cm" }),
  capacitor: m({ name: "Capacitor 1000 µF 10 V", primitive: "connect", port: null, usd: 0.4, mA: 0, v0: true, why: "Across the + and − rails of a board with motors, so starting servos can't restart it", buy: "1000uF 10V electrolytic capacitor" }),
  diode: m({ name: "Diode 1N4001", primitive: "connect", port: null, usd: 0.2, mA: 0, v0: true, why: "In the LED strips' 5 V wire, so the board's 3.3 V data reads clearly", buy: "1N4001 diode" }),
  resistor: m({ name: "Resistor 330 Ω (LED data) or 1 kΩ (MP3 player)", primitive: "connect", port: null, usd: 0.05, mA: 0, v0: true, why: "Protects the data line of each LED strip and the MP3 player", buy: "330 ohm + 1k resistor pack" }),
  mosfet: m({ name: "Small MOSFET switch module (3 pins: IN, V+, GND)", primitive: "connect", port: null, usd: 1, mA: 0, v0: true, why: "Lets a board pin run a fan or lamp cluster that needs more current than a pin gives", buy: "IRLZ44N or AO3400 MOSFET module" }),
  wheels: m({ name: "Pair of brick wheels with tyres, cross-axle hub, about 30 mm", primitive: "mechanics", port: null, usd: 2, mA: 0, v0: true, why: "The Roller base's drive wheels, straight on the servos' axles", buy: "brick compatible wheel 30mm cross axle" }),
  // mechanics (brick-compatible)
  turntable: m({ name: "Brick turntable 4x4", primitive: "mechanics", port: null, usd: 1, mA: 0, v0: true, why: "Lets a group of figures or a tower top turn", buy: "turntable 4x4 brick compatible" }),
  track_loop: m({ name: "Brick train track, small loop", primitive: "mechanics", port: null, usd: 15, mA: 0, v0: true, why: "A flight path for sleighs, dragons and planes on pillars", buy: "brick compatible train track curves + straights" }),
} as const;

export type ElecId = keyof typeof ELEC;

/** Every module that can drive a port, by port kind (first = default). */
export const BY_PORT: Record<PortKind, ElecId[]> = Object.entries(ELEC).reduce(
  (acc, [id, x]) => {
    if (x.port) (acc[x.port] ??= []).push(id as ElecId);
    return acc;
  },
  {} as Record<PortKind, ElecId[]>,
);

/** Sound effects on the speaker's microSD card: file number -> name (0001.wav, 0002.wav ...). */
export const SOUND_TRACKS = { wake: 1, kick: 2, goal: 3, bells: 4, hoho: 5, drop: 6, roar: 7, spell: 8, siren: 9, launch: 10, storm: 11, cheer: 12 } as const;
export type SoundName = keyof typeof SOUND_TRACKS;
