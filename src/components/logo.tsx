import { BRAND } from "@/lib/brand";

export default function Logo() {
  return (
    <span className="flex items-center gap-2 font-extrabold tracking-tight text-stone-900">
      <svg width="28" height="24" viewBox="0 0 28 24" aria-hidden>
        <rect x="1" y="7" width="26" height="16" rx="3" fill="#ea580c" />
        <rect x="5" y="2" width="7" height="6" rx="2" fill="#ea580c" />
        <rect x="16" y="2" width="7" height="6" rx="2" fill="#ea580c" />
        <path d="M8 15.5l3 3 7-7" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="text-lg">{BRAND.name}</span>
    </span>
  );
}
