/**
 * Sounds the phone plays when the Heart says so (["sound", name] in a game). Made on the spot with
 * Web Audio, so nothing to download and it works offline on the set's Wi-Fi. Names match
 * SOUND_TRACKS in src/lib/life/catalog.ts (the set's own speaker plays the same names from microSD).
 */
let AC: AudioContext | null = null;
let muted = false;

export function audio(): AudioContext | null {
  try {
    const W = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const C = W.AudioContext ?? W.webkitAudioContext;
    if (!AC && C) AC = new C();
    if (AC && AC.state === "suspended") void AC.resume();
  } catch { AC = null; }
  return AC;
}
export function setMuted(m: boolean) { muted = m; }
export function isMuted() { return muted; }

function tone(f: number, t0: number, d: number, type: OscillatorType = "sine", v = 0.2, slide?: number) {
  const a = audio(); if (!a || muted) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.05);
}
function noise(d = 1.4, freq = 900, v = 1) {
  const a = audio(); if (!a || muted) return;
  const n = Math.floor(a.sampleRate * d), b = a.createBuffer(1, n, a.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.min(1, i / 3000) * (1 - i / n) * v;
  const s = a.createBufferSource(), f = a.createBiquadFilter();
  f.type = "bandpass"; f.frequency.value = freq; s.buffer = b; s.connect(f).connect(a.destination); s.start();
}

const SOUNDS: Record<string, () => void> = {
  wake: () => { tone(1800, 0, 0.06, "square", 0.08); tone(523, 0.15, 0.5); tone(659, 0.35, 0.5); tone(784, 0.55, 0.9); },
  kick: () => { tone(160, 0, 0.12, "square", 0.25, 60); noise(0.12, 2500, 0.6); },
  goal: () => { noise(1.6, 900); [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.14, 0.6, "sawtooth", 0.08)); },
  bells: () => [1319, 1568, 1760, 1568, 1319].forEach((f, i) => tone(f, i * 0.12, 0.35, "triangle", 0.12)),
  hoho: () => { try { const u = new SpeechSynthesisUtterance("Ho ho ho!"); u.pitch = 0.3; u.rate = 0.8; speechSynthesis.speak(u); } catch { tone(110, 0, 0.3, "sawtooth"); } },
  drop: () => tone(700, 0, 0.3, "triangle", 0.15, 180),
  roar: () => { noise(1.2, 400); tone(90, 0, 0.9, "sawtooth", 0.25, 55); },
  spell: () => [880, 1175, 1568, 2093].forEach((f, i) => tone(f, i * 0.08, 0.4, "sine", 0.12)),
  siren: () => [0, 0.4, 0.8, 1.2].forEach((t, i) => tone(i % 2 ? 660 : 880, t, 0.38, "square", 0.08)),
  launch: () => { noise(1.6, 300); tone(120, 0, 1.5, "sawtooth", 0.15, 900); },
  storm: () => { noise(1.4, 200); tone(70, 0, 1.2, "sawtooth", 0.2); },
  cheer: () => { noise(1.8, 1500, 0.8); noise(1.2, 700, 0.5); },
  tap: () => tone(1200, 0, 0.04, "square", 0.04),
};

export function playSound(name: string) { (SOUNDS[name] ?? SOUNDS.tap)(); }
export const SOUND_NAMES = Object.keys(SOUNDS);
