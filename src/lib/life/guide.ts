/**
 * The living kit guide: one plain document per design with everything a builder (or the packing
 * team) needs: what it does, the boards, where each one hides, every wire hole by hole, the steps to
 * slot into the booklet, the added bricks and the parts list. Markdown, so it reads anywhere.
 */
import { ELEC } from "./catalog";
import type { LifePlan } from "./plan";

export function kitGuide(plan: LifePlan, prompt: string): string {
  const L: string[] = [];
  const nodes = plan.nodes;
  L.push(`# ${plan.title}: living kit guide`, "");
  L.push(`Asked for: "${prompt.replace(/\s+/g, " ").trim()}"`, "");
  L.push(plan.summary, "");
  if (plan.intent) {
    L.push("## What it does", "");
    for (const a of plan.abilities ?? []) L.push(`- **${a.label}**${a.asked ? "" : " (added)"}: ${a.how}`);
    L.push("");
  }
  L.push("## On your phone", "");
  L.push("Join the Wi-Fi **WAKU-HEART** (password `wakeitup`), open **http://192.168.4.1**, tap **Wake it up**." + (plan.game.drive.some((d) => d.player === 1) ? " A second phone opens **http://192.168.4.1/?p=2**." : ""), "");
  for (const c of plan.game.controls) L.push(`- ${c.type === "joystick" ? `Joystick${c.player ? ` (player ${c.player + 1})` : ""}` : `${c.label}${c.toggle ? " (on/off)" : ""}${c.player ? " (player 2)" : ""}`}`);
  L.push("");
  L.push(`## ${nodes.length} board${nodes.length === 1 ? "" : "s"}`, "");
  nodes.forEach((n, i) => {
    const fit = plan.fit?.find((f) => f.node === n.id);
    const w = plan.wiring?.find((x) => x.node === n.id);
    L.push(`### Board ${i}: ${n.label} (\`${n.id}\`, WAKU_NODE ${i})`, "");
    if (fit) {
      L.push(`- **Where it hides:** ${fit.bay.where}. ${fit.bay.reach}.`);
      L.push(`- **Power:** ${fit.power}${w ? `, about ${w.mA} mA at full show` : ""}.`);
    }
    L.push("");
    if (w) {
      L.push("**Set up the board**", "");
      for (const s of w.setup) L.push(`1. ${s}`);
      L.push("", "**Wires**", "", "| Part | Pin | Wires | Mount and cable |", "|---|---|---|---|");
      for (const r of w.runs) {
        const p = n.ports.find((x) => x.name === r.port)!;
        const f = fit?.parts.find((x) => x.port === r.port);
        L.push(`| ${p.does} (${r.module}) | ${p.pin} | ${r.wires.map((x) => `${x.from} → ${x.to}`).join("; ")} | ${[f?.mount, f?.cable, r.note].filter(Boolean).join(" ")} |`);
      }
      L.push("");
      for (const c of w.checks) L.push(`- ${c}`);
      L.push("");
    }
  });
  if (plan.buildSteps?.length) {
    L.push("## Build steps to add to the booklet", "");
    for (const s of plan.buildSteps) {
      L.push(`### ${s.afterStep === 0 ? "Before step 1" : `After step ${s.afterStep}`}: ${s.title}`, "");
      s.lines.forEach((l) => L.push(`1. ${l}`));
      L.push("");
    }
  }
  L.push("## Load the firmware", "");
  L.push("1. Download `waku_generated.h` from the design's Bring to life tab and put it in `firmware/waku_node/`.");
  L.push("2. In `waku_config.h` set `#define WAKU_ROLE ROLE_GENERATED`.");
  nodes.forEach((n, i) => L.push(`${i + 3}. Board ${n.id}: set \`#define WAKU_NODE ${i}\`, plug it in by USB-C, press Upload.`));
  L.push("");
  if (plan.addedBricks?.length) {
    L.push("## Bricks the plan adds", "", "| Part | Name | Colour | Qty | For |", "|---|---|---|---|---|");
    for (const b of plan.addedBricks) L.push(`| ${b.part} | ${b.name} | ${b.color} | ${b.qty} | ${b.why} |`);
    L.push("");
  }
  L.push("## Electronics", "", "| Part | Qty | Each | Total | Search for |", "|---|---|---|---|---|");
  for (const l of plan.bom) L.push(`| ${l.name} | ${l.qty} | $${l.each.toFixed(2)} | $${l.total.toFixed(2)} | ${ELEC[l.id].buy} |`);
  L.push(`| **Total** | | | **$${plan.electronicsUsd.toFixed(2)}** | Typical single-unit shop prices, December 2026 |`, "");
  if (plan.notes.length) {
    L.push("## Notes", "");
    for (const n of plan.notes) L.push(`- ${n}`);
    L.push("");
  }
  if (plan.checks && !plan.checks.ok) {
    L.push("## To fix before building", "");
    for (const p of plan.checks.problems) L.push(`- ${p}`);
    L.push("");
  }
  L.push("Sizes of the modules are typical datasheet sizes; check them against the real parts before a production run.");
  return L.join("\n") + "\n";
}
