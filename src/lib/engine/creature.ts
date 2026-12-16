/**
 * Brick-built creatures that stand on two legs: ogres, trolls, goblins, golems, yetis, robots and
 * other monsters, designed the way the big brick-built creatures in retail sets are (a chunky body of
 * bricks and curved slopes, ball-jointed arms, a sculpted head with eyes, teeth and horns, a weapon).
 * Roughly 55 to 75 real parts, about 10 x 7 studs and a little over twice a minifigure's height.
 *
 * Local frame as in asm.ts: studs, Y up, +Z forward (the creature faces +z).
 */
import { Asm, type APart } from "./asm";
import { H, PLATE, RX, RY, RZ, T, chain } from "./mesh";

export const MONSTER_KINDS = ["monster", "ogre", "troll", "goblin", "golem", "yeti", "robot", "zombie", "alien", "giant", "minotaur"] as const;
export type MonsterKind = (typeof MONSTER_KINDS)[number];

export interface MonsterColors {
  kind: MonsterKind;
  body: string;
  belly: string;
  eyes: string;
  horns: string;
  /** Club, axe or tool colour; "none" for empty hands. */
  weapon: string;
}

/** Default look for each kind (colours can be overridden). */
export const MONSTER_DEFAULTS: Record<MonsterKind, Omit<MonsterColors, "kind">> = {
  monster: { body: "olive green", belly: "sand green", eyes: "trans yellow", horns: "white", weapon: "reddish brown" },
  ogre: { body: "olive green", belly: "tan", eyes: "trans yellow", horns: "white", weapon: "reddish brown" },
  troll: { body: "sand green", belly: "dark tan", eyes: "trans red", horns: "dark tan", weapon: "dark brown" },
  goblin: { body: "lime", belly: "olive green", eyes: "trans red", horns: "dark tan", weapon: "flat silver" },
  golem: { body: "dark gray", belly: "light gray", eyes: "trans orange", horns: "trans orange", weapon: "none" },
  yeti: { body: "white", belly: "light gray", eyes: "trans light blue", horns: "medium azure", weapon: "none" },
  robot: { body: "light gray", belly: "dark gray", eyes: "trans red", horns: "yellow", weapon: "none" },
  zombie: { body: "sand green", belly: "dark blue", eyes: "trans neon green", horns: "dark tan", weapon: "none" },
  alien: { body: "medium lavender", belly: "dark purple", eyes: "trans neon green", horns: "lime", weapon: "trans neon green" },
  giant: { body: "nougat", belly: "reddish brown", eyes: "black", horns: "dark tan", weapon: "dark brown" },
  minotaur: { body: "reddish brown", belly: "dark brown", eyes: "trans red", horns: "white", weapon: "flat silver" },
};

export const MONSTER_FOOTPRINT: [number, number] = [10, 8];
export const MONSTER_PLATES = 28;

export function monsterAssembly(s: MonsterColors): APart[] {
  const a = new Asm();
  const P = PLATE;
  const { kind, body, belly, eyes, horns, weapon } = s;
  const robot = kind === "robot", golem = kind === "golem", small = kind === "goblin";
  const beastly = !robot && !golem;
  const cloth = robot ? "dark gray" : golem ? body : kind === "yeti" ? body : kind === "zombie" ? "dark blue" : kind === "alien" ? belly : "reddish brown";
  const accent = golem ? "trans orange" : robot ? "dark gray" : belly;

  a.at(T(2, 0, 1), () => {
    // ---- feet and legs ----
    const legLayers = small ? 1 : 2;
    for (const lx of [0, 4]) {
      a.plate(robot ? "dark gray" : body, 2, 3, lx, 0, 1);
      if (beastly) { a.tooth(horns, lx, P, 3); a.tooth(horns, lx + 1, P, 3); }
      else a.tile(robot ? "dark gray" : body, 2, 1, lx, P, 3);
      for (let i = 0; i < legLayers; i++) a.brick(i === legLayers - 1 && kind === "zombie" ? "dark blue" : body, 2, 2, lx, P + i * H, 1);
      if (robot) a.round("dark gray", 0.5, 1, lx + 0.5, P + legLayers * H - P, 0.5, "4073", "Plate Round 1 x 1"); // knee bolts
    }
    let y = P + legLayers * H;
    // ---- hips: a belt or loincloth plate ----
    a.plate(cloth, 6, 4, 0, y, 0);
    if (beastly && kind !== "yeti" && kind !== "alien") a.tile(cloth === "reddish brown" ? "dark brown" : cloth, 2, 1, 2, y + P, 4); // flap in front
    y += P;
    // ---- body: three columns of bricks, a pot belly in front, round shoulders ----
    const layers = small ? 2 : 3;
    const y0 = y;
    for (let l = 0; l < layers; l++) {
      const top = l === layers - 1;
      a.brick(body, 2, 4, 0, y, 0);
      a.brick(top || robot ? body : belly, 2, 4, 2, y, 0);
      a.brick(body, 2, 4, 4, y, 0);
      if (top && !robot) {
        // shoulders roll outward
        for (const z of [0, 2]) { a.curve(body, 2, 2, 0, y + H, z, 3); a.curve(body, 2, 2, 4, y + H, z, 1); }
        a.brick(body, 2, 4, 2, y + H, 0);
      }
      y += H;
    }
    if (robot) {
      // chest panel, vents and a glowing core
      a.tile("dark gray", 4, 2, 1, y, 1);
      a.at(T(3, y0 + H * 1.5, 4.02), () => a.eye("trans light blue", "trans light blue"));
      for (let l = 0; l < 2; l++) a.at(T(1, y0 + 0.3 + l * 0.45, 4), () => a.tile("dark gray", 1, 2, 0, 0, 0));
      a.plate(body, 6, 4, 0, y, 0);
      y += P;
    } else if (!small) {
      // pot belly: a curved slope bulging forward at the bottom of the body, a plate under it
      a.plate(accent, 2, 2, 2, y0 - P, 4);
      a.curve(accent, 2, 2, 2, y0, 4, 0);
      a.at(chain(T(2, y0 + 2 * H, 6), RX(Math.PI)), () => a.curve(accent, 2, 2, 0, 0, 0, 0));
      y += H;
    } else y += H;
    // back spikes (horned kinds)
    if (beastly && kind !== "yeti" && kind !== "giant" && kind !== "zombie")
      for (const [i, x] of [1, 4, 2.5].entries()) a.cone(horns, x, y - H * (i === 2 ? 0.2 : 0.6), 0.2, "4589", "Cone 1 x 1", { tip: 0.04, h: 0.8 });
    if (golem)
      // glowing cracks between the rocks
      for (const [x, yy] of [[0.4, y0 + 0.5], [4.6, y0 + 1.6], [2.4, y0 + 2.4]]) a.at(T(x, yy, 4.02), () => a.tile("trans orange", 1, 1, 0, 0, 0));

    // ---- arms on ball joints, hanging forward a little ----
    const shoulderY = y - H * (robot ? 0.6 : 1.1);
    const armLen = kind === "troll" || kind === "yeti" ? 3 : small ? 1 : 2;
    const arm = (side: 1 | -1) => {
      const ax = side < 0 ? -2 : 6;
      a.at(chain(T(ax + 1, shoulderY, 2), RX(-0.32), RZ(side * 0.12)), () => {
        a.joint("14417", "Plate 1 x 2 with Ball Joint", body);
        a.joint("14704", "Plate 1 x 2 with Ball Socket", body);
        a.ball(body, 0.48);
        for (let i = 0; i < armLen; i++) a.brick(i === 0 && kind === "zombie" ? "dark blue" : body, 2, 2, -1, -H * (i + 1), -1);
        const hy = -H * armLen;
        // hand: a plate with claws (or a robot gripper)
        a.plate(robot ? "dark gray" : body, 2, 2, -1, hy - P, -1);
        if (robot) {
          a.at(chain(T(-1, hy - P, 1), RX(Math.PI / 2)), () => a.tile("dark gray", 2, 1, 0, 0, 0));
        } else
          for (const cx of [-1, 0]) a.at(chain(T(cx, hy - P + 0.02, 1.1), RX(Math.PI)), () => a.tooth(horns, 0, 0, 0));
        // a weapon in the right hand
        if (side > 0 && weapon !== "none") {
          a.at(chain(T(0, hy - P * 0.5, 0), RX(-1.15)), () => {
            if (kind === "minotaur" || kind === "goblin") {
              // axe or spear
              a.bar("reddish brown", 4.2, "30374", "Bar 4L", 0.16);
              a.at(chain(T(-0.5, -0.2, 3.6), RY(0)), () => a.wedge(weapon, "41769", "Wedge Plate 4 x 2 Right", [[0, 0], [0, 1.4], [1.6, 0.7]], 0, 0, 0));
            } else if (kind === "alien") {
              a.bar("dark gray", 2.6, "87994", "Bar 3L", 0.18);
              a.at(T(0, 0, 2.6), () => a.flame(weapon, 0.6, "trans clear"));
            } else {
              // a spiked club: a bar with a round 2x2 brick head
              a.bar(weapon, 3.2, "87994", "Bar 3L", 0.2);
              a.at(chain(T(-1, -1, 2.6), RX(Math.PI / 2)), () => {
                a.round(weapon, 0.95, 6, 0.5, 0, 0.5, "3941", "Brick Round 2 x 2");
                for (const [sx, sz] of [[-0.15, 0.4], [1.15, 1.0], [0.6, 1.9]]) a.at(chain(T(sx, 1.2, sz), RZ(sx < 0.5 ? 1.2 : -1.2)), () => a.cone("light gray", -0.5, 0, -0.5, "4589", "Cone 1 x 1", { r: 0.28, tip: 0.03, h: 0.55 }));
              });
            }
          });
        }
      });
    };
    arm(-1);
    arm(1);

    // ---- head ----
    a.plate(body, 2, 2, 2, y, 1); // neck
    y += P;
    const hx = 1, hz = 0.5; // head 4 wide x 4 deep
    if (robot) {
      a.brick(body, 4, 2, hx, y, hz);
      a.brick(body, 4, 2, hx, y, hz + 2);
      a.brick(body, 4, 2, hx, y + H, hz);
      a.brick(body, 4, 2, hx, y + H, hz + 2);
      a.tile("dark gray", 4, 2, hx, y + 2 * H, hz + 1);
      for (const ex of [hx + 1, hx + 3]) a.at(T(ex, y + H * 1.35, hz + 4.02), () => a.eye(eyes, "trans clear"));
      a.at(T(hx + 0.5, y + 0.25, hz + 4), () => a.tile("dark gray", 3, 1, 0, 0, 0)); // mouth grille
      // antenna
      a.at(T(hx + 2, y + 2 * H + P, hz + 2), () => {
        a.at(RX(-Math.PI / 2), () => a.bar("dark gray", 1.4, "87994", "Bar 3L", 0.1));
        a.at(T(-0.5, 1.4, -0.5), () => a.round(horns, 0.42, 1, 0, 0, 0, "98138", "Tile Round 1 x 1"));
      });
      for (const sx of [hx - 0.6, hx + 4]) a.at(T(sx, y + 0.6, hz + 1.5), () => a.round("dark gray", 0.4, 3, 0, 0, 0, "3062b", "Brick Round 1 x 1"));
    } else {
      // jaw: juts forward, teeth up
      a.plate(body, 4, 4, hx, y, hz);
      a.plate(body, 4, 1, hx, y, hz + 4);
      y += P;
      a.brick(body, 4, 2, hx, y, hz);
      a.brick(kind === "yeti" ? "light gray" : body, 4, 2, hx, y, hz + 2);
      const fangs = kind === "ogre" || kind === "troll" || kind === "monster" || kind === "minotaur";
      for (const tx of [hx + 0.1, hx + 2.9]) a.cone("white", tx, y - P + P, hz + 4.05, "49668", "Plate 1 x 1 with Tooth", { r: fangs ? 0.34 : 0.2, tip: 0.01, h: fangs ? 0.95 : 0.45 });
      if (fangs) for (const tx of [hx + 1.0, hx + 2.0]) a.cone("white", tx, y, hz + 4.1, "49668", "Plate 1 x 1 with Tooth", { r: 0.18, tip: 0.01, h: 0.35 });
      // a wide mouth: dark slot across the front
      a.at(T(hx + 1, y + 0.12, hz + 4.01), () => a.tile("black", 2, 1, 0, 0, 0));
      y += H;
      // eyes under a heavy brow
      a.brick(body, 4, 2, hx, y, hz);
      a.brick(body, 4, 2, hx, y, hz + 2);
      for (const ex of [hx + 1, hx + 3]) a.at(T(ex, y + 0.62, hz + 4.02), () => a.eye(eyes, eyes.startsWith("trans") ? "black" : "white"));
      if (kind === "minotaur" || kind === "troll" || kind === "monster" || kind === "giant") a.at(T(hx + 1.5, y + 0.1, hz + 4), () => a.round(accent, 0.45, 2, 0, 0, 0, "3062b", "Brick Round 1 x 1")); // nose
      y += H;
      a.plate(body, 4, 4, hx, y, hz);
      a.at(chain(T(hx, y, hz + 2)), () => { a.curve(body, 2, 2, 0, P, 0, 0); a.curve(body, 2, 2, 2, P, 0, 0); });
      a.brick(body, 4, 2, hx, y + P, hz);
      // ears or horns
      if (kind === "goblin" || kind === "troll" || kind === "zombie" || kind === "alien") {
        a.at(chain(T(hx, y - H * 0.6, hz + 1), RZ(0.5)), () => a.slope(body, 1, 2, -1, 0, 0, 3));
        a.at(chain(T(hx + 4, y - H * 0.6, hz + 1), RZ(-0.5)), () => a.slope(body, 1, 2, 0, 0, 0, 1));
      }
      if (kind !== "zombie" && kind !== "giant") {
        const big = kind === "minotaur" || kind === "ogre" || kind === "monster" || kind === "yeti";
        for (const sx of [-1, 1])
          a.at(chain(T(hx + 2 + sx * 2.1, y + P + H * 0.7, hz + 1.2), RZ(-sx * (big ? 1.1 : 0.5)), RX(-0.35)), () =>
            a.cone(horns, -0.5, 0, -0.5, "53451", "Barb / Claw", { r: big ? 0.36 : 0.28, tip: 0.02, h: big ? 1.7 : 1.2 }));
      }
      if (kind === "alien") a.at(T(hx + 1.5, y + P + H, hz + 1.5), () => a.round(eyes, 0.42, 1, 0, 0, 0, "98138", "Tile Round 1 x 1"));
      if (kind === "yeti" || kind === "giant") a.tile(kind === "yeti" ? "white" : "reddish brown", 4, 2, hx, y + P + H, hz); // hair
    }
  });
  return a.parts;
}
