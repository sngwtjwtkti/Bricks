/**
 * Brand pieces for the "Sunday light" look (Dec 18 2026):
 * - StudType: big headlines spelled in little 1x1 brick plates (our own 5x7 lettering, capitals only)
 * - Stage: how every model is shown, on open sky with a warm sun and a soft ground shadow
 * - Hills: the paper-cut landscape layers used at the bottom of panels and in the footer
 */
import type { CSSProperties, ReactNode } from "react";

const GLYPHS: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#..##", "#...#", "#...#", ".####"],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["###", ".#.", ".#.", ".#.", ".#.", ".#.", "###"],
  J: ["..###", "...#.", "...#.", "...#.", "#..#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "?": [".###.", "#...#", "....#", "..##.", "..#..", ".....", "..#.."],
  "!": ["#", "#", "#", "#", "#", ".", "#"],
  ".": [".", ".", ".", ".", ".", ".", "#"],
  ",": [".", ".", ".", ".", ".", "#", "#"],
  "'": ["#", "#", ".", ".", ".", ".", "."],
  "-": ["...", "...", "...", "###", "...", "...", "..."],
  " ": ["..", "..", "..", "..", "..", "..", ".."],
};

/** Brick colours: [face, top highlight, shadow edge]. */
export const BRICK_COLORS = {
  sky: ["#2a9aec", "#80cbf9", "#1766a8"],
  sun: ["#ffc93c", "#ffe38f", "#cf8c00"],
  tangerine: ["#eb5a12", "#ff9c68", "#a83c0b"],
  meadow: ["#2fb36b", "#7ed9a3", "#1b7545"],
  paper: ["#fff6e9", "#ffffff", "#d9c4a6"],
  night: ["#161a30", "#373b57", "#000000"],
} as const;
export type BrickColor = keyof typeof BRICK_COLORS;
const MIX: BrickColor[] = ["sky", "sun", "tangerine", "meadow"];

/**
 * Text spelled in 1x1 plates. `color` is one colour, or "mix" for a different colour per letter.
 * Lines break on "\n". The words are also given to screen readers as plain text.
 */
export function StudType({ text, size = 6, color = "mix", className = "", as: Tag = "span" }: { text: string; size?: number; color?: BrickColor | "mix"; className?: string; as?: "span" | "h1" | "h2" | "p" }) {
  const lines = text.toUpperCase().split("\n");
  const cells: { x: number; y: number; c: BrickColor }[] = [];
  let width = 0;
  let letter = 0;
  lines.forEach((line, li) => {
    let x = 0;
    for (const ch of line) {
      const g = GLYPHS[ch] ?? GLYPHS[" "];
      const c = color === "mix" ? MIX[letter % MIX.length] : color;
      if (ch !== " ") letter++;
      g.forEach((row, ry) => [...row].forEach((v, rx) => v === "#" && cells.push({ x: x + rx, y: li * 9 + ry, c })));
      x += g[0].length + 1;
    }
    width = Math.max(width, x - 1);
  });
  const height = lines.length * 9 - 2;
  const p = 10; // one plate in svg units
  return (
    <Tag className={className} aria-label={text.replace(/\n/g, " ")}>
      <svg viewBox={`-1 -1 ${width * p + 2} ${height * p + 3}`} width={width * size} height={height * size} className="block h-auto max-w-full" aria-hidden role="presentation">
        {cells.map(({ x, y, c }) => {
          const [face, light, dark] = BRICK_COLORS[c];
          const X = x * p, Y = y * p;
          return (
            <g key={`${x}-${y}`}>
              <rect x={X + 0.4} y={Y + 1.2} width={p - 0.8} height={p - 0.8} rx={1.6} fill={dark} />
              <rect x={X + 0.4} y={Y + 0.2} width={p - 0.8} height={p - 0.8} rx={1.6} fill={face} />
              <rect x={X + 1.4} y={Y + 0.9} width={p - 2.8} height={1.1} rx={0.55} fill={light} opacity={0.75} />
              <circle cx={X + p / 2} cy={Y + p / 2 + 0.5} r={2.5} fill={dark} opacity={0.35} />
              <circle cx={X + p / 2} cy={Y + p / 2} r={2.5} fill={face} />
              <circle cx={X + p / 2 - 0.7} cy={Y + p / 2 - 0.8} r={1} fill={light} opacity={0.9} />
            </g>
          );
        })}
      </svg>
    </Tag>
  );
}

export type StageTone = "day" | "golden" | "dusk" | "meadow";
const STAGE_CLASS: Record<StageTone, string> = { day: "", golden: "stage-golden", dusk: "stage-dusk", meadow: "stage-meadow" };

/** The stage every model stands on. Put a see-through render inside. */
export function Stage({ tone = "day", className = "", style, children, shadow = true }: { tone?: StageTone; className?: string; style?: CSSProperties; children: ReactNode; shadow?: boolean }) {
  return (
    <div className={`stage ${STAGE_CLASS[tone]} ${className}`} style={style}>
      {shadow && <span className="stage-shadow" aria-hidden />}
      <div className="relative z-[1] h-full w-full">{children}</div>
    </div>
  );
}

/** The tilt-shift layer: place it after the model and before any text, inside a Stage. */
export function Tilt({ bottomOnly = false }: { bottomOnly?: boolean }) {
  return <span className={`stage-tilt ${bottomOnly ? "stage-tilt-bottom" : ""}`} aria-hidden />;
}

const HILL_TONES = {
  day: ["#bfe6a8", "#8ccf7c", "#55b35f", "#2f8f4c"],
  dusk: ["#6c5a96", "#4c4382", "#33306a", "#1d1f45"],
  clay: ["#f7d2b3", "#f2b48a", "#e39566", "#c8744a"],
} as const;

/** Paper-cut hills: four layered bands, each casting a soft shadow on the one behind. */
export function Hills({ tone = "day", className = "" }: { tone?: keyof typeof HILL_TONES; className?: string }) {
  const [a, b, c, d] = HILL_TONES[tone];
  const id = `hs-${tone}`;
  return (
    <svg viewBox="0 0 1440 220" preserveAspectRatio="none" className={`block w-full ${className}`} aria-hidden>
      <defs>
        <filter id={id} x="-5%" y="-30%" width="110%" height="160%">
          <feDropShadow dx="0" dy="-3" stdDeviation="5" floodColor="#1d1f2c" floodOpacity="0.22" />
        </filter>
      </defs>
      <path filter={`url(#${id})`} fill={a} d="M0 92 C 140 40 260 46 380 78 S 640 120 760 70 S 1020 20 1160 60 S 1360 100 1440 70 V220 H0Z" />
      <path filter={`url(#${id})`} fill={b} d="M0 128 C 120 96 230 92 350 118 S 560 150 700 112 S 960 74 1090 108 S 1330 140 1440 112 V220 H0Z" />
      <path filter={`url(#${id})`} fill={c} d="M0 160 C 150 136 260 132 400 152 S 640 178 790 150 S 1030 122 1180 148 S 1370 170 1440 156 V220 H0Z" />
      <path filter={`url(#${id})`} fill={d} d="M0 192 C 170 176 300 174 450 188 S 720 206 880 188 S 1150 170 1290 184 S 1400 196 1440 190 V220 H0Z" />
    </svg>
  );
}
