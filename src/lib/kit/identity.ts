/**
 * A living kit's identity: what makes one customer's set its own.
 *
 * Made once per order at the production bench and written into `waku_kit.h` before the boards are
 * flashed. It gives the kit its own Wi-Fi name and password (printed on the pairing card as a QR code)
 * and its own radio key, so two kits in one room never control each other.
 * The contract is /mnt/project-files/.task-notes/shared/living-kit-contract.md, section 3.
 */
import { randomInt } from "node:crypto";

export interface KitIdentity {
  order: string; // order number, e.g. WB-97D1D0
  ssid: string; // the Heart's Wi-Fi name, e.g. WISH-D1D0
  pass: string; // 8 characters, no look-alikes (no 0/o, 1/l/i)
  magic: number; // 16-bit radio key, never the dev key 0x57AC
  fw: string; // firmware version (git short sha)
}

const PASS_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";
const DEV_MAGIC = 0x57ac;

/** Make a fresh identity for an order. Store it with the production job: reprints and support need it. */
export function newKitIdentity(order: string, fw: string): KitIdentity {
  const tail = order.replace(/[^A-Za-z0-9]/g, "").slice(-4).toUpperCase() || "KIT";
  let pass = "";
  for (let i = 0; i < 8; i++) pass += PASS_CHARS[randomInt(PASS_CHARS.length)];
  let magic = DEV_MAGIC;
  while (magic === DEV_MAGIC) magic = randomInt(0x1000, 0x10000);
  return { order, ssid: `WISH-${tail}`, pass, magic, fw: fw.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 16) || "dev" };
}

const cstr = (s: string) => s.replace(/[\\"\r\n]/g, "");

/** The firmware header for this kit. Save it as firmware/waku_node/waku_kit.h on every board of the kit. */
export function kitHeader(k: KitIdentity): string {
  return [
    `// Wishbrick kit ${cstr(k.order)}: identity for every board in this kit. Made at the production bench.`,
    "#pragma once",
    `#define WAKU_KIT_ORDER "${cstr(k.order)}"`,
    `#define WAKU_FW "${cstr(k.fw)}"`,
    `#define WAKU_AP_NAME "${cstr(k.ssid)}"`,
    `#define WAKU_AP_PASS "${cstr(k.pass)}"`,
    `#define WAKU_MAGIC 0x${k.magic.toString(16).toUpperCase().padStart(4, "0")}`,
    "",
  ].join("\n");
}

/** What the pairing card's QR code holds: phones join the Heart's Wi-Fi by scanning it. */
export function wifiQrText(k: Pick<KitIdentity, "ssid" | "pass">): string {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");
  return `WIFI:T:WPA;S:${esc(k.ssid)};P:${esc(k.pass)};;`;
}

/** The address the controller opens once the phone is on the Heart's Wi-Fi. */
export const HEART_URL = "http://192.168.4.1/";
