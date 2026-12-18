/**
 * Shared types for the living-kit flow (prompt -> design -> order -> production -> play).
 * Owned by the integration thread; the contract is /mnt/project-files/.task-notes/shared/living-kit-contract.md.
 */
import type { Model } from "../engine/build";
import type { LifePlan } from "../life/plan";

export * from "./identity";

/** What a design version holds for an alive kit. */
export interface LivingKit {
  model: Model;
  life: LifePlan;
}

/** Production steps, in order. */
export const PRODUCTION_STEPS = ["pick_bricks", "pick_electronics", "flash", "test", "pack", "ship"] as const;
export type ProductionStep = (typeof PRODUCTION_STEPS)[number];

/** One flashed and tested board in a kit. */
export interface BoardRecord {
  order_id: string;
  node_id: string; // LifeNode.id
  board_mac: string | null;
  fw_sha: string;
  test_passed: boolean | null;
  tested_at: string | null;
}

/** Stock-keeping ids (contract section 6). */
export const sku = {
  brick: (ldrawPart: string, ldrawColor: number) => `brick:${ldrawPart}:${ldrawColor}`,
  elec: (elecId: string) => `elec:${elecId}`,
  kit: (designId: string, version: number, alive: boolean) => `kit:${designId}:v${version}${alive ? "+life" : ""}`,
};
export * from "./check";
