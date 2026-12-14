/**
 * Prices. Assumptions (labelled, easy to change): three kit sizes priced by piece count, plus flat
 * shipping by region. Landed cost per 300-piece kit was estimated at $26-30, so Medium at $59 keeps
 * roughly half as margin before ads.
 */
import { TIERS, type Tier } from "./engine/blueprint";

export const KIT_PRICES: Record<Tier, { cents: number; label: string; maxPieces: number }> = {
  small: { cents: 3900, label: "Small kit", maxPieces: TIERS.small.maxPieces },
  medium: { cents: 5900, label: "Medium kit", maxPieces: TIERS.medium.maxPieces },
  large: { cents: 8900, label: "Large kit", maxPieces: TIERS.large.maxPieces },
};

export const SHIP_REGIONS: Record<string, { label: string; cents: number; countries: string[] }> = {
  us: { label: "United States", cents: 995, countries: ["US"] },
  eu: { label: "EU and UK", cents: 1195, countries: ["GB", "IE", "FR", "DE", "NL", "BE", "LU", "ES", "PT", "IT", "AT", "DK", "SE", "FI", "PL", "CZ", "SK", "SI", "HR", "HU", "RO", "BG", "GR", "CY", "MT", "EE", "LV", "LT"] },
  world: { label: "Rest of world", cents: 1495, countries: ["CA", "AU", "NZ", "IL", "JP", "SG", "CH", "NO"] },
};

export const SHIP_COUNTRIES = Object.values(SHIP_REGIONS).flatMap((r) => r.countries);

export function shippingFor(country: string) {
  const c = country.toUpperCase();
  for (const r of Object.values(SHIP_REGIONS)) if (r.countries.includes(c)) return r.cents;
  return SHIP_REGIONS.world.cents;
}

/** The smallest kit size that fits the piece count (a design can be ordered in a bigger box, never smaller). */
export function tierForPieces(pieces: number): Tier | null {
  for (const t of ["small", "medium", "large"] as Tier[]) if (pieces <= KIT_PRICES[t].maxPieces) return t;
  return null;
}

export function quote(pieces: number, country = "US") {
  const tier = tierForPieces(pieces);
  if (!tier) return null;
  const kit = KIT_PRICES[tier].cents;
  const shipping = shippingFor(country);
  return { tier, kitCents: kit, shippingCents: shipping, totalCents: kit + shipping, currency: "usd" as const, taxNote: "Sales tax or VAT is added at checkout where it applies." };
}

export const money = (cents: number, currency = "usd") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
