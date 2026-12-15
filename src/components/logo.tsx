import { BRAND } from "@/lib/brand";

/** The Wishbrick mark: a cobalt 2x2 brick whose front stud is a sun-yellow wish star. */
export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <rect x="3" y="12" width="34" height="25" rx="6" fill="#1a3fb4" />
      <rect x="3" y="10" width="34" height="23" rx="6" fill="#2150dc" />
      <ellipse cx="13" cy="10" rx="6" ry="3.2" fill="#1a3fb4" />
      <rect x="7" y="4.5" width="12" height="5.5" fill="#2150dc" />
      <ellipse cx="13" cy="4.5" rx="6" ry="3.2" fill="#5a82fb" />
      <path d="M28 2.2l2.2 4.5 4.9.7-3.6 3.4.9 4.9-4.4-2.3-4.4 2.3.9-4.9-3.6-3.4 4.9-.7z" fill="#ffc21f" stroke="#cc8500" strokeWidth="1" strokeLinejoin="round" />
      <path d="M12 21.5c2.5 3.2 7 4.6 11 3" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export default function Logo() {
  return (
    <span className="flex items-center gap-2">
      <LogoMark />
      <span className="font-display text-2xl font-semibold tracking-tight text-ink-900">
        <span className="text-wish-600">Wish</span>
        <span className="text-coral-500">brick</span>
      </span>
      <span className="sr-only">{BRAND.name}</span>
    </span>
  );
}
