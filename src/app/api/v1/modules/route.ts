import { json } from "@/lib/http";
import { ELEC, SOUND_TRACKS } from "@/lib/life/catalog";

/** The module library: every electronic part a living set can use, what it does and how the firmware drives it. */
export function GET() {
  return json({
    modules: Object.entries(ELEC).map(([id, m]) => ({ id, ...m })),
    sounds: SOUND_TRACKS,
    note: "v0: the prototype firmware drives this part today. Parts with port null are power, wiring or mechanics.",
  });
}
