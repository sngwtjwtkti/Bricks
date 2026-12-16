/**
 * Front view of a Wishbrick figure, drawn as SVG from its spec (our own drawing, no third-party artwork).
 * Shaded like a moulded plastic figure under studio light: rounded head and limbs, soft highlights,
 * each hair piece and hat drawn from its own shape settings (see figure-parts.ts).
 */
import { COLORS } from "@/lib/engine/catalog";
import { facialHairOf, glassesOf, type FigureSpec } from "@/lib/figure";
import { hairPiece, type HairDraw, type HatKind } from "@/lib/figure-parts";

export type RGB = [number, number, number];
export const rgbOf = (c: string): RGB => {
  const v = (COLORS as Record<string, { rgb: readonly number[] }>)[c]?.rgb ?? [150, 150, 150];
  return [v[0], v[1], v[2]];
};
const css = (v: RGB, f = 1, add = 0) => `rgb(${v.map((x) => Math.max(0, Math.min(255, Math.round(x * f + add)))).join(",")})`;
const lum = (v: RGB) => (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) / 255;
/** A darker shade that still reads on very dark plastic. */
const deep = (v: RGB) => css(v, lum(v) < 0.18 ? 1 : 0.62, lum(v) < 0.18 ? 28 : 0);
const lightOf = (v: RGB) => css(v, lum(v) > 0.85 ? 1 : 1.18, lum(v) < 0.18 ? 34 : 16);

function hashOf(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

const INK = "#1b2a34";
// head box (front view)
const HL = 72, HR = 128, HT = 50, HB = 100, CX = 100;

export default function FigurePreview({ spec, size = 260 }: { spec: FigureSpec; size?: number }) {
  const id = `f${hashOf(JSON.stringify(spec))}`;
  const skin = rgbOf(spec.skin), hair = rgbOf(spec.hairColor), top = rgbOf(spec.torso), pc = rgbOf(spec.printColor);
  const armsC = rgbOf(spec.arms ?? spec.torso);
  const legsC = rgbOf(spec.print === "dress" ? spec.torso : spec.legs);
  const piece = hairPiece(spec.hair);
  const fh = facialHairOf(spec);
  const g = (name: string) => `url(#${id}-${name})`;
  return (
    <svg viewBox="0 0 200 262" width={size} height={(size * 262) / 200} role="img" aria-label={`Preview of ${spec.name}`}>
      <defs>
        <Cyl id={`${id}-skin`} c={skin} />
        <Cyl id={`${id}-hair`} c={hair} />
        <Cyl id={`${id}-top`} c={top} />
        <Cyl id={`${id}-arms`} c={armsC} />
        <Cyl id={`${id}-legs`} c={legsC} />
        <Cyl id={`${id}-cape`} c={rgbOf(spec.cape ?? "red")} />
        <radialGradient id={`${id}-sheen`} cx="0.35" cy="0.25" r="0.7">
          <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0.06" />
          <stop offset="1" stopColor="#000" stopOpacity="0.12" />
        </radialGradient>
        <linearGradient id={`${id}-plate`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#8a8f96" />
          <stop offset="1" stopColor="#5b6068" />
        </linearGradient>
        <filter id={`${id}-soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      {/* display plate and soft shadow */}
      <ellipse cx="100" cy="248" rx="62" ry="6" fill="#000" opacity="0.18" filter={`url(#${id}-soft)`} />
      <rect x="38" y="236" width="124" height="16" rx="4" fill={g("plate")} />
      <rect x="40" y="236.5" width="120" height="3" rx="1.5" fill="#fff" opacity="0.25" />
      {[56, 80, 104, 128].map((x) => <rect key={x} x={x} y="231" width="16" height="6" rx="1.5" fill="#7d838b" />)}
      {spec.cape && <path d="M60 116 L140 116 L152 232 L48 232 Z" fill={g("cape")} />}
      {piece.draw && <HairBack d={piece.draw} fill={g("hair")} hair={hair} />}
      <Legs spec={spec} fill={g("legs")} c={legsC} />
      {/* arms behind the torso edge */}
      <path d="M64 112 Q54 120 48 150 L46 160 L60 163 L66 134 Z" fill={g("arms")} />
      <path d="M136 112 Q146 120 152 150 L154 160 L140 163 L134 134 Z" fill={g("arms")} />
      {spec.arms && spec.arms !== spec.torso && (
        <g fill={g("top")}>
          <path d="M64 112 Q57 117 54 130 L66 134 Z" />
          <path d="M136 112 Q143 117 146 130 L134 134 Z" />
        </g>
      )}
      <Hand x={53} skin={skin} flip={false} />
      <Hand x={147} skin={skin} flip />
      {/* torso */}
      <path d="M66 108 L134 108 L142 168 L58 168 Z" fill={g("top")} />
      <Print spec={spec} top={top} pc={pc} skin={skin} />
      <path d="M66 108 L134 108 L142 168 L58 168 Z" fill={g("sheen")} opacity="0.7" />
      {/* neck and head */}
      <rect x="88" y="98" width="24" height="12" fill={css(skin, 0.82)} />
      <rect x="86" y="42" width="28" height="10" rx="3" fill={g("skin")} />
      <rect x={HL} y={HT} width={HR - HL} height={HB - HT} rx="13" fill={g("skin")} />
      <rect x={HL} y={HT} width={HR - HL} height={HB - HT} rx="13" fill={g("sheen")} opacity="0.55" />
      <Face spec={spec} hair={hair} skin={skin} />
      {fh === "long beard" && <path d="M78 88 Q100 108 122 88 L120 120 Q100 150 80 120 Z" fill={g("hair")} stroke={deep(hair)} strokeWidth="0.8" />}
      {piece.draw && <HairFront d={piece.draw} fill={g("hair")} hair={hair} id={id} />}
      {piece.hat && <Hat kind={piece.hat} c={hair} fill={g("hair")} id={id} />}
      <Accessory kind={spec.accessory} />
    </svg>
  );
}

/** Left-to-right shading of a round plastic part. */
function Cyl({ id, c }: { id: string; c: RGB }) {
  return (
    <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stopColor={css(c, 0.7)} />
      <stop offset="0.22" stopColor={css(c, 1.06, 10)} />
      <stop offset="0.5" stopColor={css(c, 1)} />
      <stop offset="0.85" stopColor={css(c, 0.86)} />
      <stop offset="1" stopColor={css(c, 0.66)} />
    </linearGradient>
  );
}

function Hand({ x, skin, flip }: { x: number; skin: RGB; flip: boolean }) {
  const s = flip ? -1 : 1;
  return (
    <g transform={`translate(${x} 166) scale(${s} 1)`}>
      <path d="M-7 -4 a8 8 0 1 0 14 0 l-4 0 a4 4 0 1 1 -6 0 Z" fill={css(skin)} stroke={css(skin, 0.75)} strokeWidth="0.8" />
      <rect x="-4" y="-9" width="8" height="5" fill={css(skin, 0.85)} />
    </g>
  );
}

function Legs({ spec, fill, c }: { spec: FigureSpec; fill: string; c: RGB }) {
  if (spec.print === "dress") {
    return <path d="M64 166 L136 166 L148 232 L52 232 Z" fill={fill} stroke={css(c, 0.7)} strokeWidth="1" />;
  }
  return (
    <g>
      <rect x="64" y="166" width="72" height="16" rx="3" fill={fill} />
      <rect x="64" y="180" width="34" height="46" rx="3" fill={fill} />
      <rect x="102" y="180" width="34" height="46" rx="3" fill={fill} />
      <rect x="98" y="182" width="4" height="44" fill={css(c, 0.55)} />
      <rect x="62" y="221" width="38" height="11" rx="3" fill={css(c, 0.82)} />
      <rect x="100" y="221" width="38" height="11" rx="3" fill={css(c, 0.82)} />
      <rect x="66" y="182" width="6" height="40" rx="3" fill="#fff" opacity="0.12" />
    </g>
  );
}

// ---------------------------------------------------------------------------------------------
// face

export function Face({ spec, hair, skin }: { spec: FigureSpec; hair: RGB; skin: RGB }) {
  const brow = lum(hair) > 0.6 ? css(hair, 0.55) : deep(hair);
  const fh = facialHairOf(spec), gl = glassesOf(spec);
  const darkSkin = lum(skin) < 0.35;
  const ink = darkSkin ? "#140c08" : INK;
  const eye = (x: number) => (
    <g key={x}>
      <ellipse cx={x} cy="72" rx="3.3" ry="4.3" fill={ink} />
      <circle cx={x + 1.1} cy="70.4" r="1.1" fill="#fff" />
      {spec.lashes && <path d={`M${x + (x < CX ? -3 : 3)} 69 l${x < CX ? -3 : 3} -2`} stroke={ink} strokeWidth="1.4" strokeLinecap="round" />}
    </g>
  );
  const eyes = spec.face === "wink" ? (
    <>{eye(88)}<path d="M107 72 q5 -4 10 0" stroke={ink} strokeWidth="2.6" fill="none" strokeLinecap="round" /></>
  ) : spec.face === "surprised" ? (
    <>
      <circle cx="88" cy="71" r="4.6" fill="#fff" stroke={ink} strokeWidth="2" /><circle cx="88" cy="71.5" r="2.2" fill={ink} />
      <circle cx="112" cy="71" r="4.6" fill="#fff" stroke={ink} strokeWidth="2" /><circle cx="112" cy="71.5" r="2.2" fill={ink} />
    </>
  ) : (
    <>{eye(88)}{eye(112)}</>
  );
  const browY = spec.face === "surprised" ? 61 : 64;
  const brows = spec.face === "determined" ? (
    <path d="M81 62 l12 3.5 M119 62 l-12 3.5" stroke={brow} strokeWidth="2.6" strokeLinecap="round" />
  ) : (
    <path d={`M82 ${browY} q6 -3.5 12 0 M106 ${browY} q6 -3.5 12 0`} stroke={brow} strokeWidth="2.3" fill="none" strokeLinecap="round" />
  );
  const lip = css(skin, 0.6);
  const mouth =
    spec.face === "grin" ? (
      <g><path d="M86 83 q14 15 28 0 Z" fill={ink} /><path d="M88.5 84 q11.5 5 23 0 l-1 2.6 q-10.5 3.5 -21 0 Z" fill="#fff" /></g>
    ) : spec.face === "calm" ? <path d="M91 87 q9 2.5 18 0" stroke={ink} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    : spec.face === "surprised" ? <ellipse cx="100" cy="88" rx="3.6" ry="4.4" fill={ink} />
    : spec.face === "determined" ? <path d="M89 89 q11 -4.5 22 0" stroke={ink} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    : <path d="M87 84 q13 12 26 0" stroke={ink} strokeWidth="2.6" fill="none" strokeLinecap="round" />;
  const hc = css(hair, lum(hair) > 0.75 ? 0.92 : 1);
  return (
    <g>
      {brows}
      {eyes}
      {spec.freckles && <g fill={css(skin, 0.66)}>{[[79, 79], [83, 82], [80, 84], [121, 79], [117, 82], [120, 84]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.2" />)}</g>}
      {fh === "stubble" && <g opacity="0.42"><path d="M75 80 Q76 99 100 99 Q124 99 125 80 Q118 90 110 82 Q100 79 90 82 Q82 90 75 80 Z" fill={hc} /></g>}
      {(fh === "short beard" || fh === "full beard" || fh === "long beard") && (
        <path d={fh === "short beard" ? "M73 76 Q74 99 100 100 Q126 99 127 76 L124 76 Q120 92 100 94 Q80 92 76 76 Z" : "M73 72 Q72 101 100 101 Q128 101 127 72 L123 72 Q121 82 113 86 Q100 80 87 86 Q79 82 77 72 Z"} fill={hc} />
      )}
      {(fh === "goatee") && <path d="M93 90 Q100 88 107 90 L106 99 Q100 101 94 99 Z" fill={hc} />}
      {(fh === "moustache" || fh === "goatee" || fh === "full beard" || fh === "long beard" || fh === "short beard") && (
        <path d="M86 82.5 Q93 77 100 80 Q107 77 114 82.5 Q108 84 100 82.5 Q92 84 86 82.5 Z" fill={hc} />
      )}
      {mouth}
      {spec.lashes && spec.face !== "grin" && <path d="M95 84.6 q5 1.6 10 0" stroke={lip} strokeWidth="1" fill="none" opacity="0.5" />}
      {gl !== "none" && (
        <g stroke={INK} strokeWidth="2" fill={gl === "sunglasses" ? "#1b2a34" : "rgba(220,240,255,0.18)"}>
          {gl === "round" ? (
            <><circle cx="88" cy="72" r="7.5" /><circle cx="112" cy="72" r="7.5" /></>
          ) : (
            <><rect x="79" y="66" width="18" height="12" rx={gl === "sunglasses" ? 5 : 3} /><rect x="103" y="66" width="18" height="12" rx={gl === "sunglasses" ? 5 : 3} /></>
          )}
          <path d="M96 71 q4 -2 8 0" fill="none" />
          <path d="M79 70 l-6 -1 M121 70 l6 -1" fill="none" />
          {gl === "sunglasses" && <path d="M82 69 l5 -1.6 M106 69 l5 -1.6" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.4" />}
        </g>
      )}
    </g>
  );
}

// ---------------------------------------------------------------------------------------------
// hair

const sideBottom = (l: HairDraw["length"]) => ({ none: 66, ear: 80, chin: 102, shoulder: 124, long: 150, "very long": 166 })[l];
const halfOf = (d: HairDraw) => 56 * d.width + 3;
const topOf = (d: HairDraw) => HT - 5 - d.top * 34;

/** Hair that hangs behind the shoulders (long hair, ponytails) drawn before the body. */
function HairBack({ d, fill, hair }: { d: HairDraw; fill: string; hair: RGB }) {
  const half = halfOf(d);
  const yb = sideBottom(d.length);
  const out: React.ReactNode[] = [];
  if (d.length === "shoulder" || d.length === "long" || d.length === "very long") {
    out.push(<path key="back" d={`M${CX - half} 70 L${CX - half - 2} ${yb} Q${CX} ${yb + 6} ${CX + half + 2} ${yb} L${CX + half} 70 Z`} fill={css(hair, 0.72)} />);
  }
  if (d.extra === "ponytail" || d.extra === "short ponytail") {
    const len = d.extra === "ponytail" ? 74 : 40;
    out.push(<path key="pony" d={`M${CX + half - 8} 58 Q${CX + half + 18} 66 ${CX + half + 10} ${58 + len} Q${CX + half + 2} ${48 + len * 0.6} ${CX + half - 4} 74 Z`} fill={fill} stroke={deep(hair)} strokeWidth="0.8" />);
  }
  return <g>{out}</g>;
}

function HairFront({ d, fill, hair, id }: { d: HairDraw; fill: string; hair: RGB; id: string }) {
  const half = halfOf(d), yt = topOf(d), yb = sideBottom(d.length);
  const L = CX - half, R = CX + half;
  const stroke = deep(hair);
  if (d.extra === "mohawk") {
    const spikes = [-6, 0, 6].map((x, i) => `L${CX + x - 3} ${HT - 4} L${CX + x} ${yt - (i === 1 ? 10 : 4)} L${CX + x + 3} ${HT - 4}`).join(" ");
    return (
      <g>
        <rect x={HL + 2} y={HT} width={HR - HL - 4} height="14" rx="10" fill={css(hair)} opacity="0.35" />
        <path d={`M${CX - 9} ${HT + 8} L${CX - 9} ${HT - 4} ${spikes} L${CX + 9} ${HT - 4} L${CX + 9} ${HT + 8} Z`} fill={fill} stroke={stroke} strokeWidth="0.8" />
      </g>
    );
  }
  if (d.length === "none") {
    // buzz cut: a thin shadow of hair printed on the head
    return <path d={`M${HL + 1} 66 Q${HL} ${HT + 2} ${CX} ${HT} Q${HR} ${HT + 2} ${HR - 1} 66 Q${HR - 6} 58 ${CX} 57 Q${HL + 6} 58 ${HL + 1} 66 Z`} fill={css(hair)} opacity="0.55" />;
  }
  // inner edge: down the face sides, then the hairline across the forehead
  const inset = d.length === "ear" ? 2 : 0;
  const lineAt = (x: number) => {
    const t = (x - HL) / (HR - HL); // 0 at the photo's left of the head
    switch (d.fringe) {
      case "straight": return 61 + Math.sin(t * Math.PI) * 1.5;
      case "side-left": return 69 - t * 14;
      case "side-right": return 55 + t * 14;
      case "centre": return 53 + Math.abs(t - 0.5) * 22;
      case "swept-back": return 55 + Math.abs(t - 0.5) * 6;
      case "quiff": return 57 + Math.abs(t - 0.5) * 8;
      default: return 56;
    }
  };
  const steps = 8;
  const line = Array.from({ length: steps + 1 }, (_, i) => {
    const x = HR - inset - ((HR - HL - inset * 2) * i) / steps;
    return `L${x.toFixed(1)} ${lineAt(x).toFixed(1)}`;
  }).join(" ");
  const innerBottom = Math.min(yb, 100);
  const longIn = d.length === "shoulder" || d.length === "long" || d.length === "very long";
  // outer outline: up the left, over the top, down the right; texture changes the edge
  const top = topEdge(d, L, R, yt);
  const sideL = sideEdge(d, L, yb, -1), sideR = sideEdge(d, R, yb, 1);
  const path = [
    `M${L} ${yb}`,
    sideL,
    top,
    sideR,
    `L${R} ${yb}`,
    longIn ? `Q${HR + 4} ${yb - 6} ${HR - 3} ${innerBottom} L${HR - inset} 74` : `L${HR - inset} ${yb} L${HR - inset} 74`,
    line,
    longIn ? `L${HL + inset} 74 L${HL + 3} ${innerBottom} Q${HL - 4} ${yb - 6} ${L} ${yb}` : `L${HL + inset} ${yb} Z`,
    "Z",
  ].join(" ");
  const curls = d.texture === "curly" || d.texture === "coils";
  return (
    <g>
      <path d={path} fill={fill} stroke={stroke} strokeWidth="0.9" strokeLinejoin="round" />
      {curls && <Curls d={d} L={L} R={R} yt={yt} yb={yb} hair={hair} />}
      {d.texture === "tousled" && <path d={`M${CX - 14} ${yt + 10} q6 6 3 14 M${CX + 4} ${yt + 8} q5 7 1 16 M${CX + 18} ${yt + 12} q4 5 2 11`} stroke={stroke} strokeWidth="1.2" fill="none" opacity="0.7" />}
      {(d.texture === "smooth" || d.texture === "wavy") && (
        <path d={`M${CX - half * 0.55} ${yt + 12} Q${CX} ${yt + 3} ${CX + half * 0.55} ${yt + 12}`} stroke="#fff" strokeOpacity={lum(hair) > 0.7 ? 0.35 : 0.22} strokeWidth="4" fill="none" strokeLinecap="round" />
      )}
      {d.fringe === "centre" && <path d={`M${CX} ${yt + 4} L${CX} 54`} stroke={stroke} strokeWidth="1.2" />}
      {(d.fringe === "side-left" || d.fringe === "side-right") && <path d={`M${d.fringe === "side-left" ? CX + 12 : CX - 12} ${yt + 5} Q${CX} ${yt + 12} ${d.fringe === "side-left" ? HL + 6 : HR - 6} 66`} stroke={stroke} strokeWidth="1.1" fill="none" opacity="0.8" />}
      {d.extra && <HairExtraFront d={d} fill={fill} hair={hair} L={L} R={R} yt={yt} id={id} />}
    </g>
  );
}

function topEdge(d: HairDraw, L: number, R: number, yt: number) {
  if (d.extra === "flat top") return `L${L} ${yt + 6} Q${L} ${yt} ${L + 6} ${yt} L${R - 6} ${yt} Q${R} ${yt} ${R} ${yt + 6}`;
  if (d.texture === "spiky") {
    const n = 7;
    const pts = Array.from({ length: n }, (_, i) => {
      const x0 = L + ((R - L) * i) / n, x1 = L + ((R - L) * (i + 0.5)) / n, x2 = L + ((R - L) * (i + 1)) / n;
      const lift = Math.sin(((i + 0.5) / n) * Math.PI);
      const base = yt + 12 - lift * 6;
      return `L${x0.toFixed(1)} ${base.toFixed(1)} L${x1.toFixed(1)} ${(yt - 4 - lift * 6).toFixed(1)} L${x2.toFixed(1)} ${base.toFixed(1)}`;
    }).join(" ");
    return `L${L} ${yt + 16} ${pts} L${R} ${yt + 16}`;
  }
  if (d.extra === "high bun" || d.extra === "bun" || d.extra === "two buns") {
    return `L${L} ${HT + 6} C${L} ${yt - 2} ${CX - (R - L) * 0.3} ${yt} ${CX} ${yt} C${CX + (R - L) * 0.3} ${yt} ${R} ${yt - 2} ${R} ${HT + 6}`;
  }
  if (d.fringe === "quiff") {
    return `L${L} ${HT + 6} C${L} ${yt + 10} ${CX - 18} ${yt + 6} ${CX - 6} ${yt} C${CX + 4} ${yt - 6} ${CX + 20} ${yt + 2} ${CX + 16} ${yt + 10} C${R - 2} ${yt + 8} ${R} ${yt + 14} ${R} ${HT + 6}`;
  }
  const bump = d.texture === "tousled" ? 3 : 0;
  return `L${L} ${HT + 6} C${L} ${yt - 2 + bump} ${CX - (R - L) * 0.32} ${yt} ${CX} ${yt} C${CX + (R - L) * 0.32} ${yt - bump} ${R} ${yt - 2} ${R} ${HT + 6}`;
}

function sideEdge(d: HairDraw, x: number, yb: number, dir: -1 | 1) {
  // walking up the left side (dir -1) or down the right side (dir 1)
  if (d.texture !== "wavy" && d.texture !== "curly") return "";
  const y0 = HT + 8;
  const n = Math.max(2, Math.round((yb - y0) / 14));
  const pts: string[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const y = dir === -1 ? yb - (yb - y0) * t : y0 + (yb - y0) * t;
    const yPrev = dir === -1 ? yb - (yb - y0) * ((i - 1) / n) : y0 + (yb - y0) * ((i - 1) / n);
    pts.push(`Q${x + dir * 5} ${((y + yPrev) / 2).toFixed(1)} ${x} ${y.toFixed(1)}`);
  }
  return dir === -1 ? pts.join(" ") : `L${x} ${y0} ${pts.join(" ")}`;
}

function Curls({ d, L, R, yt, yb, hair }: { d: HairDraw; L: number; R: number; yt: number; yb: number; hair: RGB }) {
  const r = d.texture === "coils" ? 4.2 : 5.5;
  const dots: [number, number][] = [];
  // round the outline
  const cx = CX, cy = (yt + HT + 20) / 2;
  const rx = (R - L) / 2, ry = (HT + 20 - yt) / 2 + 6;
  for (let a = Math.PI; a <= Math.PI * 2 + 0.01; a += Math.PI / 9) dots.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  for (let y = HT + 18; y < yb; y += r * 1.8) { dots.push([L + 1, y]); dots.push([R - 1, y]); }
  const hi = lightOf(hair);
  return (
    <g>
      {dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={r} fill={css(hair)} stroke={deep(hair)} strokeWidth="0.7" />)}
      {dots.filter((_, i) => i % 2 === 0).map(([x, y], i) => <path key={`h${i}`} d={`M${x - r * 0.4} ${y - r * 0.2} q${r * 0.4} ${-r * 0.5} ${r * 0.8} 0`} stroke={hi} strokeWidth="1" fill="none" />)}
    </g>
  );
}

function HairExtraFront({ d, fill, hair, L, R, yt }: { d: HairDraw; fill: string; hair: RGB; L: number; R: number; yt: number; id: string }) {
  const stroke = deep(hair);
  switch (d.extra) {
    case "bun":
      return <circle cx={CX} cy={yt - 7} r="10" fill={fill} stroke={stroke} strokeWidth="0.9" />;
    case "high bun":
      return <g><ellipse cx={CX} cy={yt - 13} rx="15" ry="13" fill={fill} stroke={stroke} strokeWidth="0.9" /><path d={`M${CX - 9} ${yt - 14} q9 -7 18 0`} stroke={stroke} fill="none" /></g>;
    case "two buns":
      return <g><circle cx={L + 9} cy={yt - 2} r="10" fill={fill} stroke={stroke} strokeWidth="0.9" /><circle cx={R - 9} cy={yt - 2} r="10" fill={fill} stroke={stroke} strokeWidth="0.9" /></g>;
    case "pigtails":
      return (
        <g>
          {[L - 2, R + 2].map((x, i) => (
            <g key={x}>
              <path d={`M${x} 74 Q${x + (i ? 12 : -12)} 96 ${x + (i ? 4 : -4)} 128 Q${x + (i ? -4 : 4)} 104 ${x + (i ? -3 : 3)} 76 Z`} fill={fill} stroke={stroke} strokeWidth="0.8" />
              <rect x={x - 4} y="74" width="8" height="5" rx="2" fill="#e0457b" />
            </g>
          ))}
        </g>
      );
    case "braid":
      return <g>{[0, 1, 2, 3, 4, 5].map((i) => <ellipse key={i} cx={L + 3 - (i % 2) * 2} cy={84 + i * 9} rx="6.5" ry="5.5" fill={fill} stroke={stroke} strokeWidth="0.8" />)}<rect x={L - 3} y="136" width="10" height="4" rx="2" fill={stroke} /></g>;
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------------------------
// hats

function Hat({ kind, c, fill, id }: { kind: HatKind; c: RGB; fill: string; id: string }) {
  const stroke = deep(c);
  const band = (y: number, h = 7) => <rect x={HL - 4} y={y} width={HR - HL + 8} height={h} rx="3" fill={fill} stroke={stroke} strokeWidth="0.8" />;
  switch (kind) {
    case "cap":
      return (
        <g>
          <path d={`M${HL - 2} 62 C${HL - 2} 34 ${HR + 2} 34 ${HR + 2} 62 Z`} fill={fill} stroke={stroke} strokeWidth="0.9" />
          <path d={`M${HL - 4} 61 Q${CX} 54 ${HR + 4} 61 Q${HR + 12} 66 ${HR + 6} 69 Q${CX} 62 ${HL - 6} 69 Q${HL - 12} 66 ${HL - 4} 61 Z`} fill={css(c, 0.85)} stroke={stroke} strokeWidth="0.9" />
          <circle cx={CX} cy="36" r="3" fill={css(c, 0.8)} />
        </g>
      );
    case "beanie":
      return (
        <g>
          <path d={`M${HL - 3} 64 C${HL - 3} 26 ${HR + 3} 26 ${HR + 3} 64 Z`} fill={fill} stroke={stroke} strokeWidth="0.9" />
          {band(56, 10)}
          {[-18, -9, 0, 9, 18].map((x) => <path key={x} d={`M${CX + x} 57 v8`} stroke={stroke} strokeWidth="1" opacity="0.6" />)}
        </g>
      );
    case "fedora":
      return (
        <g>
          <ellipse cx={CX} cy="58" rx="44" ry="7" fill={css(c, 0.85)} stroke={stroke} strokeWidth="0.9" />
          <path d={`M${HL} 58 L${HL + 4} 34 Q${CX} 28 ${HR - 4} 34 L${HR} 58 Z`} fill={fill} stroke={stroke} strokeWidth="0.9" />
          <path d={`M${CX - 8} 32 q8 6 16 0`} stroke={stroke} fill="none" />
          <rect x={HL + 1} y="50" width={HR - HL - 2} height="6" fill={css(c, 0.55)} />
        </g>
      );
    case "top hat":
      return (
        <g>
          <ellipse cx={CX} cy="56" rx="38" ry="6" fill={css(c, 0.85)} stroke={stroke} strokeWidth="0.9" />
          <rect x={HL + 4} y="14" width={HR - HL - 8} height="42" rx="3" fill={fill} stroke={stroke} strokeWidth="0.9" />
          <rect x={HL + 4} y="46" width={HR - HL - 8} height="6" fill={css(c, 0.55)} />
        </g>
      );
    case "wide brim":
      return (
        <g>
          <ellipse cx={CX} cy="56" rx="56" ry="8" fill={css(c, 0.85)} stroke={stroke} strokeWidth="0.9" />
          <path d={`M${HL + 2} 56 L${HL + 6} 36 Q${CX} 32 ${HR - 6} 36 L${HR - 2} 56 Z`} fill={fill} stroke={stroke} strokeWidth="0.9" />
        </g>
      );
    case "bowler":
      return (
        <g>
          <ellipse cx={CX} cy="58" rx="38" ry="5" fill={css(c, 0.85)} stroke={stroke} strokeWidth="0.9" />
          <path d={`M${HL} 58 C${HL} 26 ${HR} 26 ${HR} 58 Z`} fill={fill} stroke={stroke} strokeWidth="0.9" />
          <rect x={HL + 1} y="51" width={HR - HL - 2} height="5" fill={css(c, 0.55)} />
        </g>
      );
    case "hood":
      return <path d={`M${HL - 10} 112 L${HL - 10} 64 C${HL - 10} 26 ${HR + 10} 26 ${HR + 10} 64 L${HR + 10} 112 L${HR - 2} 112 L${HR - 2} 66 Q${CX} 54 ${HL + 2} 66 L${HL + 2} 112 Z`} fill={fill} stroke={stroke} strokeWidth="0.9" />;
    case "crown":
      return <path d="M72 54 l0 -22 l12 10 l9 -15 l7 13 l7 -13 l9 15 l12 -10 l0 22 Z" fill={fill} stroke="#7a5a1a" strokeWidth="1.2" />;
    case "wizard hat":
      return <g><path d="M100 0 L134 56 L66 56 Z" fill={fill} stroke={stroke} strokeWidth="0.9" /><ellipse cx="100" cy="56" rx="46" ry="7" fill={css(c, 0.85)} stroke={stroke} strokeWidth="0.9" /></g>;
    case "pirate hat":
      return <g><path d="M56 58 q44 -54 88 0 q-44 -12 -88 0 Z" fill={fill} stroke={stroke} strokeWidth="0.9" /><path d="M94 38 l6 6 l6 -6 l-6 -6 Z" fill="#fff" /></g>;
    case "space helmet":
      return <g><circle cx="100" cy="72" r="45" fill="rgba(200,235,255,0.28)" stroke="#9cc" strokeWidth="3" /><path d="M70 48 q14 -14 34 -14" stroke="#fff" strokeOpacity="0.7" strokeWidth="3" fill="none" /><rect x="64" y="108" width="72" height="8" rx="3" fill="#ddd" /></g>;
    case "chef hat":
      return <g fill={`url(#${id}-hair)`} stroke="#c9c9c9" strokeWidth="1.2"><rect x="72" y="40" width="56" height="16" /><circle cx="82" cy="30" r="14" /><circle cx="100" cy="23" r="16" /><circle cx="118" cy="30" r="14" /></g>;
    case "hard hat":
      return <g><path d={`M${HL - 2} 58 C${HL - 2} 28 ${HR + 2} 28 ${HR + 2} 58 Z`} fill={fill} stroke={stroke} strokeWidth="0.9" /><rect x={HL - 8} y="54" width={HR - HL + 16} height="7" rx="3" fill={fill} stroke={stroke} strokeWidth="0.9" /><rect x={CX - 3} y="30" width="6" height="25" rx="2" fill={css(c, 0.85)} /></g>;
  }
}

// ---------------------------------------------------------------------------------------------
// torso prints

export function Print({ spec, top, pc, skin }: { spec: FigureSpec; top: RGB; pc: RGB; skin: RGB }) {
  const P = css(pc), D = css(top, 0.62);
  const tie = spec.tie ? css(rgbOf(spec.tie)) : "#b40000";
  const letter = (spec.initial || spec.name[0] || "W").toUpperCase();
  switch (spec.print) {
    case "stripes":
      return <g fill={P}>{[116, 130, 144, 158].map((y) => <rect key={y} x={60 + (y - 108) * 0.13} y={y} width={80 - (y - 108) * 0.26 + 4} height="6" />)}</g>;
    case "t-shirt":
      return <path d="M88 108 q12 9 24 0" stroke={D} strokeWidth="2.5" fill="none" />;
    case "v-neck":
      return <path d="M88 108 L100 126 L112 108 Z" fill={css(skin)} stroke={D} strokeWidth="2" />;
    case "collared shirt":
      return <g><path d="M86 108 L100 118 L114 108 L112 120 L100 118 L88 120 Z" fill={P} stroke={D} strokeWidth="1" />{[126, 138, 150, 162].map((y) => <circle key={y} cx="100" cy={y} r="1.6" fill={D} />)}<path d="M100 118 v50" stroke={D} strokeWidth="1" /></g>;
    case "sweater":
      return <g><path d="M86 108 q14 12 28 0" stroke={P} strokeWidth="4" fill="none" /><rect x="58" y="160" width="84" height="8" fill={P} opacity="0.85" /></g>;
    case "hoodie":
      return <g><path d="M80 108 q20 20 40 0" stroke={P} strokeWidth="5" fill="none" /><rect x="82" y="142" width="36" height="17" rx="5" fill={P} /><path d="M94 114 v16 M106 114 v16" stroke={P} strokeWidth="2.5" /></g>;
    case "zip jacket":
      return <g><path d="M100 108 v60" stroke={P} strokeWidth="2.5" /><path d="M84 108 l16 8 l16 -8" stroke={P} strokeWidth="3" fill="none" /><rect x="68" y="130" width="12" height="4" fill={P} /></g>;
    case "open jacket":
      return <g><path d="M88 108 L112 108 L108 168 L92 168 Z" fill={P} /><path d="M88 108 L96 140 M112 108 L104 140" stroke={D} strokeWidth="2" /></g>;
    case "suit":
    case "suit and tie":
      return (
        <g>
          <path d="M88 108 L112 108 L100 150 Z" fill={P} />
          {spec.print === "suit and tie" && <path d="M100 111 l-4 6 l4 26 l4 -26 Z" fill={tie} stroke={css(rgbOf(spec.tie ?? "red"), 0.6)} strokeWidth="0.6" />}
          <path d="M86 108 L100 152 L114 108" stroke={D} strokeWidth="2.2" fill="none" />
          <path d="M88 108 L94 124 L90 128 M112 108 L106 124 L110 128" stroke={D} strokeWidth="1.4" fill="none" />
          {[156, 163].map((y) => <circle key={y} cx="100" cy={y} r="1.6" fill={D} />)}
          <rect x="116" y="128" width="10" height="2.5" fill={D} />
        </g>
      );
    case "shirt and tie":
      return <g><path d="M86 108 L114 108 L110 168 L90 168 Z" fill={P} /><path d="M100 112 l-5 8 l5 34 l5 -34 Z" fill={tie} /></g>;
    case "jacket":
      return <g><path d="M66 108 L92 108 L96 168 L58 168 Z" fill={P} /><path d="M108 108 L134 108 L142 168 L104 168 Z" fill={P} /></g>;
    case "overalls":
      return <g fill={P}><rect x="80" y="132" width="40" height="36" /><rect x="80" y="108" width="6" height="26" /><rect x="114" y="108" width="6" height="26" /><circle cx="83" cy="132" r="2" fill="#ddd" /><circle cx="117" cy="132" r="2" fill="#ddd" /></g>;
    case "armour":
      return <g><path d="M70 112 L130 112 L134 150 L100 162 L66 150 Z" fill={P} opacity="0.92" /><path d="M100 116 v42" stroke="#0004" strokeWidth="2" /></g>;
    case "lab coat":
      return <g><path d="M62 108 L92 108 L96 168 L58 168 Z" fill={P} /><path d="M108 108 L138 108 L142 168 L104 168 Z" fill={P} /><rect x="114" y="126" width="12" height="9" fill="#2150dc" /></g>;
    case "sports top":
      return <g fill={P}><rect x="66" y="108" width="12" height="60" /><rect x="122" y="108" width="12" height="60" /><text x="100" y="152" textAnchor="middle" fontSize="28" fontWeight="700" fontFamily="sans-serif">{(spec.name.length % 9) + 1}</text></g>;
    case "space suit":
      return <g><rect x="80" y="120" width="40" height="22" rx="3" fill={P} /><circle cx="90" cy="131" r="4" fill="#d01012" /><circle cx="110" cy="131" r="4" fill="#1e5aa8" /><path d="M84 108 q16 10 32 0" stroke={P} strokeWidth="4" fill="none" /></g>;
    case "heart":
      return <path d="M100 156 l-18 -18 a10 10 0 0 1 18 -12 a10 10 0 0 1 18 12 Z" fill={P} />;
    case "star":
      return <path d="M100 118 l7 14 l15 2 l-11 10 l3 15 l-14 -8 l-14 8 l3 -15 l-11 -10 l15 -2 Z" fill={P} />;
    case "initial":
      return <text x="100" y="156" textAnchor="middle" fontSize="40" fontWeight="800" fontFamily="sans-serif" fill={P}>{letter}</text>;
    case "dress":
      return <path d="M76 108 L124 108 L128 168 L72 168 Z" fill={P} opacity="0.35" />;
    default:
      return null;
  }
}

function Accessory({ kind }: { kind: FigureSpec["accessory"] }) {
  const at = "translate(146 120)";
  switch (kind) {
    case "book":
      return <g transform={at}><rect x="-4" y="32" width="22" height="28" rx="2" fill="#5f3109" /><rect x="-1" y="35" width="16" height="22" fill="#f4f4f4" /></g>;
    case "lantern":
      return <g transform={at}><rect x="0" y="50" width="12" height="16" rx="2" fill="#f5cd2f" stroke="#555" strokeWidth="2" /><path d="M6 44 v6" stroke="#555" strokeWidth="2" /></g>;
    case "torch":
      return <g transform={at}><rect x="2" y="10" width="6" height="44" fill="#5f3109" /><path d="M5 0 q10 8 0 14 q-10 -6 0 -14 Z" fill="#f08f1c" /></g>;
    case "wand":
      return <g transform={at}><path d="M4 50 L14 10" stroke="#5f3109" strokeWidth="4" /><circle cx="15" cy="7" r="4" fill="#c0ff00" /></g>;
    case "staff":
      return <g transform={at}><rect x="3" y="-30" width="5" height="100" fill="#5f3109" /><circle cx="5" cy="-34" r="7" fill="#68c3e2" /></g>;
    case "sword":
    case "sword and shield":
      return <g><g transform={at}><rect x="3" y="-14" width="6" height="56" fill="#ccc" /><rect x="-4" y="40" width="20" height="5" fill="#aa7f2e" /></g>{kind === "sword and shield" && <path d="M30 132 h26 v20 q0 16 -13 22 q-13 -6 -13 -22 Z" fill="#1e5aa8" stroke="#aa7f2e" strokeWidth="3" />}</g>;
    case "bow":
      return <g transform={at}><path d="M4 -10 q24 40 0 80" stroke="#5f3109" strokeWidth="4" fill="none" /><path d="M4 -10 v80" stroke="#ddd" strokeWidth="1.5" /></g>;
    case "spear":
      return <g transform={at}><rect x="3" y="-30" width="4" height="100" fill="#5f3109" /><path d="M5 -44 l6 14 h-12 Z" fill="#ccc" /></g>;
    default:
      return null;
  }
}
