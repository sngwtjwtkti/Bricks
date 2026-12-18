/**
 * Shipping label stub: everything the label and customs form need, worked out from the order.
 * There is no carrier account yet, so the label page prints our own label with the address, parcel
 * facts and customs lines; once a carrier is chosen its API fills `trackingUrl` and a real label.
 *
 * Customs and battery facts below are our working understanding (Dec 2026), to be confirmed with
 * the chosen carrier: toys ship under HS 9503.00; parts with built-in lithium-ion cells ship as
 * "lithium ion batteries contained in equipment" (UN3481, IATA PI 967 section II, under 100 Wh each).
 */
import type { LifePlan } from "../life/plan";
import type { OrderRow } from "../store";

export const BRICK_GRAMS = 1.1; // average compatible brick, estimate
export const BOX_GRAMS = { small: 180, medium: 260, large: 380 } as const;
export const GRAMS_PER_PART = 45; // board + battery + pouch, estimate
export const GRAMS_PER_MOTOR = 12;

export function estimateWeight(o: Pick<OrderRow, "piece_count" | "tier">, life: LifePlan | null) {
  const motors = life?.bom.filter((b) => /servo|motor|solenoid/.test(b.id)).reduce((n, b) => n + b.qty, 0) ?? 0;
  return Math.round(o.piece_count * BRICK_GRAMS + BOX_GRAMS[o.tier] + (life ? life.nodes.length * GRAMS_PER_PART + motors * GRAMS_PER_MOTOR : 0));
}

export function boxFor(o: Pick<OrderRow, "tier">) {
  return { small: "Box S 20x15x8 cm", medium: "Box M 28x20x10 cm", large: "Box L 38x28x12 cm" }[o.tier];
}

export interface CustomsLine { description: string; hs: string; qty: number; valueUsd: number; origin: string }

export function customsFor(o: OrderRow, life: LifePlan | null) {
  const lines: CustomsLine[] = [{ description: "Plastic construction toy set (building bricks) with printed booklet", hs: "9503.00", qty: 1, valueUsd: o.kit_cents / 100, origin: "CN" }];
  if (life) lines.push({ description: `Electronic modules for the toy set (${life.nodes.length} small boards, motors, lights) with lithium-ion cells inside`, hs: "9503.00", qty: life.nodes.length, valueUsd: o.life_cents / 100, origin: "CN" });
  const hasLithium = !!life?.bom.some((b) => b.id === "power_bank" || b.id === "lipo");
  return {
    lines,
    totalUsd: lines.reduce((s, l) => s + l.valueUsd, 0),
    battery: hasLithium ? "Lithium ion batteries contained in equipment, UN3481, PI 967 section II. Battery mark on the box." : null,
    domestic: o.country === "IL",
    note: o.country === "IL" ? "Domestic Israeli parcel: no customs form." : "Commercial invoice in the pouch on the box. Duties paid by the receiver unless the carrier is set to DDP.",
  };
}
