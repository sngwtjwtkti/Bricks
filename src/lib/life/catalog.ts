/**
 * Electronics for the living-set prototype (WAKU Engine v0): off-the-shelf parts that plug together
 * with jumper wires, no soldering. Prices are typical single-unit shop prices in USD (December 2026);
 * check them before quoting a customer.
 */
export const ELEC = {
  board: { name: "Seeed XIAO ESP32S3 with headers", usd: 7.5, why: "The brain of each part: radio, logic, pins" },
  servo_cont: { name: "Brick-compatible servo, continuous rotation", usd: 10, why: "Wheels, turntables, track carriages" },
  servo_pos: { name: "Brick-compatible servo, positional", usd: 10, why: "Legs, arms, wings, doors, flags, keepers" },
  magnet: { name: "5 V electromagnet module with driver", usd: 7, why: "Holds a steel-core ball or a gift" },
  led_strip: { name: "Addressable LED strip, 5 V, 1 m (60 LEDs)", usd: 12, why: "Every light: windows, eyes, fire, beacons" },
  beam: { name: "Infrared break-beam sensor pair", usd: 4, why: "Goals, chimneys, finish lines" },
  button: { name: "Brick-mounted push button", usd: 1, why: "Things kids press on the set" },
  power_bank: { name: "Small USB power bank, about 5,000 mAh", usd: 12, why: "Powers one part for a play session" },
  breadboard: { name: "Mini breadboard, 170 holes", usd: 1.5, why: "Plugs the wires together, no soldering" },
  jumpers: { name: "Jumper wire pack (male-male and male-female)", usd: 5, why: "All the connections" },
  usb_cable: { name: "Short USB-C cable", usd: 3, why: "Power and loading the code" },
} as const;
export type ElecId = keyof typeof ELEC;
