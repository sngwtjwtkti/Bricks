/**
 * Prompt checks before any design work. Blocks brand names and licensed characters (we can't sell
 * those), weapons that look real, and adult or hateful requests. The list is deliberately simple;
 * staff also review every order before it goes to the supplier.
 */
const BRANDS = ["lego", "legos", "duplo", "bionicle", "mega bloks", "cobi", "playmobil"];
const CHARACTERS = [
  "mickey", "minnie", "disney", "pixar", "marvel", "spider-man", "spiderman", "batman", "superman", "avengers", "iron man",
  "star wars", "darth vader", "yoda", "mandalorian", "pokemon", "pikachu", "mario", "luigi", "zelda", "sonic", "minecraft",
  "harry potter", "hogwarts", "frozen", "elsa", "barbie", "hello kitty", "transformers", "optimus prime", "paw patrol",
  "peppa pig", "shrek", "minion", "simpsons", "spongebob", "ninjago", "fortnite", "roblox", "millennium falcon",
  "ferrari", "lamborghini", "porsche", "tesla", "bmw", "mercedes", "bugatti",
];
const UNSAFE = ["gun", "rifle", "pistol", "bomb", "grenade", "swastika", "nazi", "kkk", "nude", "naked", "sex", "porn", "penis", "drugs", "cocaine"];

export interface ModerationResult {
  ok: boolean;
  reason?: string;
  category?: "brand" | "character" | "unsafe" | "length";
}

const has = (text: string, words: string[]) => words.find((w) => new RegExp(`(^|[^a-z])${w.replace(/[-]/g, "[- ]?")}(s|es)?([^a-z]|$)`).test(text));

export function moderatePrompt(prompt: string): ModerationResult {
  const p = prompt.toLowerCase().trim();
  if (p.length < 3) return { ok: false, reason: "Describe your model in a few words.", category: "length" };
  if (p.length > 500) return { ok: false, reason: "Please keep the description under 500 characters.", category: "length" };
  const b = has(p, BRANDS);
  if (b) return { ok: false, reason: "We can't use other brick brands' names. Describe the model itself instead.", category: "brand" };
  const c = has(p, CHARACTERS);
  if (c) return { ok: false, reason: `"${c}" is a trademarked name or character, so we can't make it. Try describing your own version (for example "a red race car" or "a friendly yellow robot").`, category: "character" };
  const u = has(p, UNSAFE);
  if (u) return { ok: false, reason: "We can't make that one. Try something else.", category: "unsafe" };
  return { ok: true };
}
