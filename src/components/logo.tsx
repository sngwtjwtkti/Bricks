import { BRAND } from "@/lib/brand";

/**
 * The Wishbrick mark (Dec 18 2026): a sun rising over the studded top of a green brick, inside a square of sky.
 * Read it as "a wish coming up over the bricks". Works down to 16 px; the wordmark is lowercase Bricolage Grotesque.
 */
export function LogoMark({ size = 34, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className={className}>
      <defs>
        <linearGradient id="wb-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4fb3f6" />
          <stop offset="1" stopColor="#a9dcfb" />
        </linearGradient>
        <clipPath id="wb-tile">
          <rect width="40" height="40" rx="11" />
        </clipPath>
      </defs>
      <g clipPath="url(#wb-tile)">
        <rect width="40" height="40" fill="url(#wb-sky)" />
        <circle cx="20" cy="24" r="14" fill="#ffd45c" opacity="0.35" />
        <circle cx="20" cy="24" r="9.5" fill="#ffc93c" />
        <circle cx="17" cy="21" r="3" fill="#ffe38f" />
        {/* the brick: three studs on top, then the body */}
        <rect x="4.5" y="22.5" width="7" height="5" rx="1.6" fill="#2fb36b" />
        <rect x="16.5" y="22.5" width="7" height="5" rx="1.6" fill="#2fb36b" />
        <rect x="28.5" y="22.5" width="7" height="5" rx="1.6" fill="#2fb36b" />
        <rect x="4.5" y="22.5" width="7" height="1.6" rx="0.8" fill="#7ed9a3" />
        <rect x="16.5" y="22.5" width="7" height="1.6" rx="0.8" fill="#7ed9a3" />
        <rect x="28.5" y="22.5" width="7" height="1.6" rx="0.8" fill="#7ed9a3" />
        <rect x="0" y="26.5" width="40" height="14" fill="#2fb36b" />
        <rect x="0" y="26.5" width="40" height="2" fill="#7ed9a3" />
        <rect x="0" y="36" width="40" height="5" fill="#1b7545" opacity="0.45" />
      </g>
    </svg>
  );
}

export function Wordmark({ className = "text-ink-900" }: { className?: string }) {
  return <span aria-hidden className={`font-display text-[25px] font-extrabold leading-none tracking-[-0.045em] ${className}`}>wishbrick</span>;
}

export default function Logo({ size = 32, className = "text-ink-900" }: { size?: number; className?: string }) {
  return (
    <span className="flex items-center gap-2">
      <LogoMark size={size} />
      <Wordmark className={className} />
      <span className="sr-only">{BRAND.name}</span>
    </span>
  );
}
