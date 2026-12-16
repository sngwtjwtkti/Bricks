/**
 * Front view of a Wishbrick figure, drawn as SVG from its spec (our own drawing, no third-party artwork).
 */
import { COLORS } from "@/lib/engine/catalog";
import type { FigureSpec } from "@/lib/figure";

const rgb = (c: string) => {
  const v = (COLORS as Record<string, { rgb: readonly number[] }>)[c]?.rgb ?? [150, 150, 150];
  return `rgb(${v[0]},${v[1]},${v[2]})`;
};
const shade = (c: string, f: number) => {
  const v = (COLORS as Record<string, { rgb: readonly number[] }>)[c]?.rgb ?? [150, 150, 150];
  return `rgb(${v.map((x) => Math.max(0, Math.min(255, Math.round(x * f)))).join(",")})`;
};

export default function FigurePreview({ spec, size = 260 }: { spec: FigureSpec; size?: number }) {
  const skin = rgb(spec.skin), hair = rgb(spec.hairColor), top = rgb(spec.torso), pc = rgb(spec.printColor), legs = rgb(spec.print === "dress" ? spec.torso : spec.legs);
  const ink = "#1b2a34";
  const hat = ["cap", "beanie", "crown", "wizard hat", "pirate hat", "space helmet", "chef hat", "hard hat"].includes(spec.hair);
  const letter = (spec.initial || spec.name[0] || "W").toUpperCase();
  return (
    <svg viewBox="0 0 200 260" width={size} height={(size * 260) / 200} role="img" aria-label={`Preview of ${spec.name}`}>
      {/* display plate */}
      <rect x="40" y="236" width="120" height="16" rx="4" fill="#646464" />
      <rect x="40" y="236" width="120" height="5" rx="2" fill="#7a7a7a" />
      {spec.cape && <path d="M62 118 L138 118 L150 232 L50 232 Z" fill={shade(spec.cape, 0.85)} />}
      {/* legs */}
      {spec.print === "dress" ? (
        <path d="M66 168 L134 168 L144 232 L56 232 Z" fill={top} stroke={shade(spec.torso, 0.7)} strokeWidth="2" />
      ) : (
        <>
          <rect x="66" y="166" width="68" height="16" rx="3" fill={legs} />
          <rect x="66" y="180" width="32" height="50" rx="3" fill={legs} />
          <rect x="102" y="180" width="32" height="50" rx="3" fill={legs} />
          <rect x="64" y="222" width="36" height="10" rx="3" fill={shade(spec.legs, 0.8)} />
          <rect x="100" y="222" width="36" height="10" rx="3" fill={shade(spec.legs, 0.8)} />
        </>
      )}
      {/* arms and hands */}
      <path d="M62 112 L46 160 L58 164 L72 122 Z" fill={top} />
      <path d="M138 112 L154 160 L142 164 L128 122 Z" fill={top} />
      <circle cx="51" cy="166" r="8" fill={skin} />
      <circle cx="149" cy="166" r="8" fill={skin} />
      {/* torso */}
      <path d="M66 108 L134 108 L142 168 L58 168 Z" fill={top} stroke={shade(spec.torso, 0.75)} strokeWidth="2" />
      <Print spec={spec} pc={pc} letter={letter} />
      {/* neck and head */}
      <rect x="88" y="98" width="24" height="12" fill={skin} />
      <rect x="70" y="48" width="60" height="54" rx="14" fill={skin} stroke={shade(spec.skin, 0.8)} strokeWidth="2" />
      <rect x="88" y="40" width="24" height="10" rx="3" fill={skin} />
      <Face spec={spec} ink={ink} hair={hair} />
      {!hat && <Hair spec={spec} hair={hair} />}
      {hat && <Hat spec={spec} hair={hair} />}
      <Accessory kind={spec.accessory} />
    </svg>
  );
}

function Face({ spec, ink, hair }: { spec: FigureSpec; ink: string; hair: string }) {
  const eyes = spec.face === "wink" ? (
    <>
      <circle cx="88" cy="72" r="4" fill={ink} />
      <path d="M106 72 q6 -5 12 0" stroke={ink} strokeWidth="3" fill="none" strokeLinecap="round" />
    </>
  ) : spec.face === "surprised" ? (
    <>
      <circle cx="88" cy="71" r="5" fill="#fff" stroke={ink} strokeWidth="2.5" />
      <circle cx="112" cy="71" r="5" fill="#fff" stroke={ink} strokeWidth="2.5" />
    </>
  ) : (
    <>
      <circle cx="88" cy="72" r="4" fill={ink} />
      <circle cx="112" cy="72" r="4" fill={ink} />
    </>
  );
  const mouth =
    spec.face === "grin" ? <path d="M86 84 q14 14 28 0 Z" fill={ink} /> :
    spec.face === "calm" ? <path d="M90 87 h20" stroke={ink} strokeWidth="3" strokeLinecap="round" /> :
    spec.face === "surprised" ? <circle cx="100" cy="88" r="4" fill={ink} /> :
    spec.face === "determined" ? <path d="M88 89 q12 -5 24 0" stroke={ink} strokeWidth="3" fill="none" strokeLinecap="round" /> :
    <path d="M86 84 q14 12 28 0" stroke={ink} strokeWidth="3" fill="none" strokeLinecap="round" />;
  return (
    <g>
      {spec.face === "determined" && <path d="M82 63 l12 3 M118 63 l-12 3" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />}
      {eyes}
      {spec.glasses && (
        <g stroke={ink} strokeWidth="2.5" fill="none">
          <circle cx="88" cy="72" r="8" />
          <circle cx="112" cy="72" r="8" />
          <path d="M96 72 h8" />
        </g>
      )}
      {spec.freckles && (
        <g fill="#b8743f">
          <circle cx="80" cy="81" r="1.5" /><circle cx="84" cy="84" r="1.5" /><circle cx="116" cy="84" r="1.5" /><circle cx="120" cy="81" r="1.5" />
        </g>
      )}
      {spec.beard ? <path d="M72 80 q28 40 56 0 v14 q-28 22 -56 0 Z" fill={hair} /> : mouth}
      {spec.beard && <path d="M90 86 q10 6 20 0" stroke="#1b2a34" strokeWidth="2.5" fill="none" strokeLinecap="round" />}
    </g>
  );
}

function Hair({ spec, hair }: { spec: FigureSpec; hair: string }) {
  switch (spec.hair) {
    case "bald":
      return null;
    case "long":
      return <path d="M66 70 q0 -34 34 -34 q34 0 34 34 v50 h-12 v-52 q-22 -8 -44 0 v52 h-12 Z" fill={hair} />;
    case "curly":
      return <g fill={hair}>{[70, 82, 94, 106, 118, 130].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 46 : 50} r="11" />)}<circle cx="68" cy="62" r="8" /><circle cx="132" cy="62" r="8" /></g>;
    case "bun":
      return <g fill={hair}><circle cx="100" cy="30" r="12" /><path d="M68 66 q0 -30 32 -30 q32 0 32 30 q-32 -12 -64 0 Z" /></g>;
    case "ponytail":
      return <g fill={hair}><path d="M68 66 q0 -30 32 -30 q32 0 32 30 q-32 -12 -64 0 Z" /><path d="M128 52 q22 10 14 50 q-6 -20 -16 -30 Z" /></g>;
    case "spiky":
      return <path d="M68 64 l4 -22 l10 10 l8 -18 l10 14 l10 -16 l8 18 l10 -8 l4 22 q-32 -12 -64 0 Z" fill={hair} />;
    default:
      return <path d="M68 66 q0 -30 32 -30 q32 0 32 30 q-14 -8 -26 -6 q-10 -10 -24 -2 q-8 2 -14 8 Z" fill={hair} />;
  }
}

function Hat({ spec, hair }: { spec: FigureSpec; hair: string }) {
  switch (spec.hair) {
    case "cap":
      return <g fill={hair}><path d="M68 58 q0 -24 32 -24 q32 0 32 24 Z" /><rect x="96" y="54" width="48" height="8" rx="4" /></g>;
    case "beanie":
      return <g fill={hair}><path d="M66 62 q0 -30 34 -30 q34 0 34 30 Z" /><rect x="64" y="56" width="72" height="10" rx="4" /><circle cx="100" cy="28" r="6" /></g>;
    case "crown":
      return <path d="M70 52 l0 -22 l12 10 l9 -14 l9 14 l9 -14 l9 14 l12 -10 l0 22 Z" fill={hair} stroke="#7a5a1a" strokeWidth="2" />;
    case "wizard hat":
      return <g fill={hair}><path d="M100 2 L132 56 L68 56 Z" /><ellipse cx="100" cy="56" rx="44" ry="7" /></g>;
    case "pirate hat":
      return <g fill={hair}><path d="M60 56 q40 -50 80 0 q-40 -10 -80 0 Z" /><path d="M94 36 l6 6 l6 -6 l-6 -6 Z" fill="#fff" /></g>;
    case "space helmet":
      return <g><circle cx="100" cy="72" r="44" fill="rgba(200,235,255,0.35)" stroke="#9cc" strokeWidth="3" /><rect x="66" y="108" width="68" height="8" rx="3" fill="#ddd" /></g>;
    case "chef hat":
      return <g fill="#fff" stroke="#ccc" strokeWidth="2"><rect x="72" y="40" width="56" height="16" /><circle cx="82" cy="30" r="14" /><circle cx="100" cy="24" r="16" /><circle cx="118" cy="30" r="14" /></g>;
    case "hard hat":
      return <g fill={hair}><path d="M68 58 q0 -28 32 -28 q32 0 32 28 Z" /><rect x="62" y="54" width="76" height="8" rx="3" /></g>;
    default:
      return null;
  }
}

function Print({ spec, pc, letter }: { spec: FigureSpec; pc: string; letter: string }) {
  switch (spec.print) {
    case "stripes":
      return <g fill={pc}>{[118, 134, 150].map((y) => <rect key={y} x={60 + (y - 108) * 0.13} y={y} width={80 - (y - 108) * 0.26 + 4} height="7" />)}</g>;
    case "jacket":
      return <g><path d="M66 108 L92 108 L96 168 L58 168 Z" fill={pc} /><path d="M108 108 L134 108 L142 168 L104 168 Z" fill={pc} /></g>;
    case "hoodie":
      return <g><path d="M84 108 q16 16 32 0" stroke={pc} strokeWidth="5" fill="none" /><rect x="84" y="142" width="32" height="16" rx="5" fill={pc} /><path d="M94 112 v14 M106 112 v14" stroke={pc} strokeWidth="2.5" /></g>;
    case "shirt and tie":
      return <g><path d="M86 108 L114 108 L110 168 L90 168 Z" fill={pc} /><path d="M100 112 l-5 8 l5 34 l5 -34 Z" fill="#b40000" /></g>;
    case "overalls":
      return <g fill={pc}><rect x="80" y="132" width="40" height="36" /><rect x="80" y="108" width="6" height="26" /><rect x="114" y="108" width="6" height="26" /></g>;
    case "armour":
      return <g><path d="M70 112 L130 112 L134 150 L100 162 L66 150 Z" fill={pc} opacity="0.9" /><path d="M100 116 v42" stroke="#0004" strokeWidth="2" /></g>;
    case "lab coat":
      return <g><path d="M62 108 L92 108 L96 168 L58 168 Z" fill={pc} /><path d="M108 108 L138 108 L142 168 L104 168 Z" fill={pc} /><rect x="114" y="126" width="12" height="9" fill="#2150dc" /></g>;
    case "sports top":
      return <g fill={pc}><rect x="66" y="108" width="12" height="60" /><rect x="122" y="108" width="12" height="60" /><text x="100" y="152" textAnchor="middle" fontSize="28" fontWeight="700" fontFamily="sans-serif">{(spec.name.length % 9) + 1}</text></g>;
    case "heart":
      return <path d="M100 156 l-18 -18 a10 10 0 0 1 18 -12 a10 10 0 0 1 18 12 Z" fill={pc} />;
    case "star":
      return <path d="M100 118 l7 14 l15 2 l-11 10 l3 15 l-14 -8 l-14 8 l3 -15 l-11 -10 l15 -2 Z" fill={pc} />;
    case "initial":
      return <text x="100" y="156" textAnchor="middle" fontSize="40" fontWeight="800" fontFamily="sans-serif" fill={pc}>{letter}</text>;
    case "dress":
      return <path d="M76 108 L124 108 L128 168 L72 168 Z" fill={pc} opacity="0.35" />;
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
