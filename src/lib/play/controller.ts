/**
 * The phone controller, in plain DOM so the very same code runs in two places:
 *  - on the Wishbrick site (/play/<kit>), against the simulated Heart, and
 *  - on the Heart itself (bundled into firmware/waku_node/waku_page.h), against the real set.
 *
 * It builds its controls from the kit's game file (layout.ts), keeps the score, plays the sounds,
 * hands out players, and shows which parts of the set are online.
 */
import { deckFor, iconFor, teamColor } from "./layout";
import { APP_VERSION, type FromHeart, type HeartLink, type PlayControl, type PlayGame, type PortView } from "./protocol";
import { audio, isMuted, playSound, setMuted } from "./sounds";
import { CONTROLLER_CSS } from "./style";

export interface ControllerOptions {
  link: HeartLink;
  /** A game to put on the Heart if it doesn't have it yet (the hand-off from the site). */
  install?: { kit: string; hash: string; game: PlayGame } | null;
  /** Which player this phone asks to be (0 = first). */
  want?: number;
  /** Simulated set: lets a person break a beam or press a button on the set from the screen. */
  sim?: { trigger(event: string): void; sensorEvents(): { event: string; label: string }[] };
  /** The Heart's own page can take a firmware file. */
  firmware?: boolean;
  /** Where "Wishbrick" in the menu goes. */
  home?: string;
  /** Called when the person asks for the real set (site only). */
  onConnectReal?: () => void;
}

type El = HTMLElement;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
const buzz = (ms = 12) => { try { navigator.vibrate?.(ms); } catch { /* no vibration */ } };

export function mountController(root: El, o: ControllerOptions): { destroy(): void } {
  if (!document.getElementById("wbp-css")) { const s = h("style"); s.id = "wbp-css"; s.textContent = CONTROLLER_CSS; document.head.appendChild(s); }
  root.innerHTML = "";
  const app = h("div", "wb-play");
  root.appendChild(app);

  // ---- top bar
  const top = h("header", "wbp-top");
  const titleBox = h("div", "wbp-title");
  const name = h("b", "wbp-name", "Your set");
  const conn = h("span", "wbp-conn");
  const dot = h("i", "wbp-dot");
  const status = h("span", "", "Looking for your set…");
  conn.append(dot, status);
  titleBox.append(name, conn);
  const playerBtn = h("button", "wbp-chip", "Player 1");
  playerBtn.type = "button";
  playerBtn.setAttribute("aria-label", "Change player");
  const menuBtn = h("button", "wbp-round", "⋯");
  menuBtn.type = "button";
  menuBtn.setAttribute("aria-label", "More");
  top.append(titleBox, playerBtn, menuBtn);

  const hint = h("p", "wbp-hint");
  hint.hidden = true;

  const score = h("div", "wbp-score");
  score.hidden = true;

  const wake = h("button", "wbp-wake", "Wake it up");
  wake.type = "button";

  // ---- the deck
  const deck = h("section", "wbp-deck");
  const joyWrap = h("div", "wbp-joywrap");
  const joy = h("div", "wbp-joy");
  const knob = h("div", "wbp-knob");
  joy.appendChild(knob);
  joy.setAttribute("aria-label", "Joystick: drive");
  joyWrap.appendChild(joy);
  const actions = h("div", "wbp-actions");
  const hero = h("button", "wbp-hero");
  hero.type = "button";
  const btns = h("div", "wbp-btns");
  const sliders = h("div", "wbp-sliders");
  actions.append(hero, btns, sliders);
  deck.append(joyWrap, actions);

  const say = h("p", "wbp-say");
  say.setAttribute("aria-live", "polite");

  const setView = h("section", "wbp-set");
  setView.hidden = true;
  const setTitle = h("p", "wbp-label", "Your set (simulated)");
  const setGrid = h("div", "wbp-setgrid");
  const sensors = h("div", "wbp-sensors");
  setView.append(setTitle, setGrid, sensors);

  const partsBox = h("section", "wbp-parts");
  const partsTitle = h("p", "wbp-label", "Parts online");
  const parts = h("div", "wbp-partlist");
  partsBox.append(partsTitle, parts);

  // ---- menu sheet
  const sheet = h("div", "wbp-sheet");
  sheet.hidden = true;
  const sheetCard = h("div", "wbp-sheetcard");
  sheet.appendChild(sheetCard);

  app.append(top, hint, score, wake, deck, say, setView, partsBox, sheet);

  // ---- state
  let game: { id: string; name: string; controls: PlayControl[]; games: { id: string; label: string }[]; drive?: PlayGame["drive"]; score?: boolean } | null = null;
  let me = Math.max(0, Math.min(3, o.want ?? 0));
  let players = 1;
  let awake = false;
  let info: Extract<FromHeart, { t: "info" }> | null = null;
  let installed = false;
  let lostTimer: ReturnType<typeof setTimeout> | null = null;
  const toggles = new Map<string, boolean>();
  const spin = new Map<string, number>();
  const timers: ReturnType<typeof setInterval>[] = [];

  const send = o.link.send.bind(o.link);

  function setStatus(s: "connecting" | "open" | "closed") {
    dot.className = `wbp-dot ${s === "open" ? "on" : s === "closed" ? "off" : ""}`;
    status.textContent = o.link.simulated ? "Simulated set" : s === "open" ? "Connected to your set" : s === "closed" ? "Lost the set. Trying again…" : "Looking for your set…";
    if (lostTimer) clearTimeout(lostTimer);
    if (s !== "open" && !o.link.simulated) {
      lostTimer = setTimeout(() => {
        hint.hidden = false;
        hint.textContent = "Can't reach the set. Check that it's switched on and that this phone is on the set's Wi-Fi (its name starts with WISH- or WAKU-).";
      }, 4000);
    } else hint.hidden = true;
    if (s === "open") { send({ t: "hello", app: APP_VERSION, v: APP_VERSION }); send({ t: "join", want: me }); }
  }

  function renderDeck() {
    if (!game) return;
    const d = deckFor(game, me);
    joyWrap.hidden = !d.joystick;
    deck.classList.toggle("nojoy", !d.joystick);
    hero.hidden = !d.hero;
    if (d.hero) { hero.innerHTML = ""; hero.append(h("span", "wbp-ico", iconFor(d.hero)), h("span", "", d.hero.label ?? d.hero.id ?? "Go")); bindButton(hero, d.hero); }
    btns.innerHTML = "";
    for (const c of d.buttons) {
      const b = h("button", "wbp-btn");
      b.type = "button";
      b.append(h("span", "wbp-ico", iconFor(c)), h("span", "", c.label ?? c.id ?? ""));
      bindButton(b, c);
      btns.appendChild(b);
    }
    sliders.innerHTML = "";
    for (const c of d.sliders) {
      const row = h("label", "wbp-slider");
      const lab = h("span", "", c.label ?? c.id ?? "");
      const r = h("input") as HTMLInputElement;
      r.type = "range"; r.min = String(c.min ?? 0); r.max = String(c.max ?? 180); r.value = String(Math.round(((c.min ?? 0) + (c.max ?? 180)) / 2));
      let last = 0;
      r.addEventListener("input", () => { const now = Date.now(); if (now - last > 60) { last = now; send({ t: "val", id: c.id!, v: Number(r.value) }); } });
      r.addEventListener("change", () => send({ t: "val", id: c.id!, v: Number(r.value) }));
      row.append(lab, r);
      sliders.appendChild(row);
    }
    if (!d.joystick && !d.hero && !d.buttons.length && !d.sliders.length) btns.appendChild(h("p", "wbp-empty", "This set runs a show by itself. Wake it up and watch."));
    playerBtn.hidden = !(game.drive ?? []).some((x) => x.player > 0) && players < 2;
  }

  function bindButton(b: HTMLButtonElement, c: PlayControl) {
    const id = c.id ?? "";
    b.setAttribute("aria-label", c.label ?? id);
    if (c.toggle) b.setAttribute("aria-pressed", String(!!toggles.get(id)));
    b.onpointerdown = (e) => {
      e.preventDefault();
      audio();
      buzz();
      if (!awake) { nudgeWake(); return; }
      if (c.toggle) { const v = !toggles.get(id); toggles.set(id, v); b.setAttribute("aria-pressed", String(v)); }
      b.classList.add("hit");
      setTimeout(() => b.classList.remove("hit"), 160);
      send({ t: "btn", id, p: me });
    };
    b.onclick = (e) => e.preventDefault();
  }

  function nudgeWake() { wake.classList.remove("nudge"); void wake.offsetWidth; wake.classList.add("nudge"); }

  function renderScore(s: Record<string, number>) {
    const entries = Object.entries(s);
    score.hidden = !entries.length && !game?.score;
    score.innerHTML = "";
    if (!entries.length) { score.appendChild(h("span", "wbp-score0", "0 - 0")); return; }
    entries.forEach(([team, pts], i) => {
      const t = h("span", "wbp-team");
      t.style.setProperty("--team", teamColor(team, i));
      t.append(h("b", "", String(pts)), h("span", "", team));
      score.appendChild(t);
    });
  }

  function renderParts(list: { name: string; on: boolean; rssi: number; ports: number }[]) {
    parts.innerHTML = "";
    if (!list.length) { parts.appendChild(h("p", "wbp-empty", "No parts yet. Switch them on: each one joins by itself.")); return; }
    for (const n of list) {
      const c = h("span", `wbp-part ${n.on ? "on" : ""}`);
      const bars = n.on ? (n.rssi > -55 ? 3 : n.rssi > -70 ? 2 : 1) : 0;
      c.append(h("i", `wbp-bars b${bars}`), h("span", "", n.name));
      c.title = n.on ? `${n.ports} ports, signal ${n.rssi} dBm` : "offline";
      parts.appendChild(c);
    }
  }

  function renderSet(list: PortView[]) {
    setView.hidden = false;
    const byNode = new Map<string, PortView[]>();
    for (const p of list) { if (!byNode.has(p.node)) byNode.set(p.node, []); byNode.get(p.node)!.push(p); }
    for (const [node, ports] of byNode) {
      let card = setGrid.querySelector<HTMLElement>(`[data-node="${node}"]`);
      if (!card) {
        card = h("div", "wbp-node");
        card.dataset.node = node;
        card.appendChild(h("b", "", node));
        setGrid.appendChild(card);
      }
      for (const p of ports) {
        const key = `${p.node}.${p.port}`;
        let row = card.querySelector<HTMLElement>(`[data-port="${p.port}"]`);
        if (!row) {
          row = h("div", `wbp-port k-${p.kind}`);
          row.dataset.port = p.port;
          const vis = h("span", "wbp-vis");
          if (p.kind === "leds") for (let i = 0; i < 5; i++) vis.appendChild(h("i"));
          else if (p.kind === "motor") vis.appendChild(h("i", "wbp-wheel"));
          else if (p.kind === "servo") vis.appendChild(h("i", "wbp-arm"));
          row.append(vis, h("span", "wbp-pname", p.port), h("span", "wbp-pval"));
          card.appendChild(row);
        }
        const vis = row.querySelector<HTMLElement>(".wbp-vis")!;
        const val = row.querySelector<HTMLElement>(".wbp-pval")!;
        if (p.kind === "motor") {
          const a = (spin.get(key) ?? 0) + p.value * 2.2;
          spin.set(key, a);
          (vis.firstChild as HTMLElement).style.transform = `rotate(${a}deg)`;
          val.textContent = p.value ? `${p.value > 0 ? "forward" : "back"} ${Math.abs(p.value)}%` : "stopped";
        } else if (p.kind === "servo") {
          (vis.firstChild as HTMLElement).style.transform = `rotate(${p.value - 90}deg)`;
          val.textContent = `${p.value}°`;
        } else if (p.kind === "leds") {
          vis.dataset.fx = p.fx ?? "off";
          vis.style.setProperty("--c", p.color ?? "#000000");
          val.textContent = p.fx === "off" ? "off" : p.fx ?? "";
        } else if (p.kind === "switch" || p.kind === "light" || p.kind === "sound") {
          row.classList.toggle("lit", p.value > 0);
          val.textContent = p.kind === "sound" ? (p.value ? `track ${p.value}` : "quiet") : p.value > 0 ? "on" : "off";
        } else if (p.kind === "display") {
          val.textContent = p.text ?? "";
        } else {
          val.textContent = "sensor";
        }
      }
    }
    if (o.sim && !sensors.childElementCount) {
      for (const s of o.sim.sensorEvents()) {
        const b = h("button", "wbp-sensor", s.label);
        b.type = "button";
        b.onclick = () => { buzz(); o.sim!.trigger(s.event); };
        sensors.appendChild(b);
      }
    }
  }

  function showSay(m: string) {
    say.textContent = m;
    say.classList.remove("pop"); void say.offsetWidth; say.classList.add("pop");
  }

  // ---- messages from the Heart
  o.link.onState(setStatus);
  o.link.onMessage((m) => {
    if (m.t === "game") {
      game = m;
      name.textContent = m.name || "Your set";
      if (m.score) renderScore({});
      renderDeck();
      if (o.sim) { sensors.innerHTML = ""; setGrid.innerHTML = ""; }
    } else if (m.t === "awake") {
      awake = m.v;
      app.classList.toggle("awake", awake);
      wake.hidden = awake;
    } else if (m.t === "say") showSay(m.m);
    else if (m.t === "sound") playSound(m.n);
    else if (m.t === "score") renderScore(m.s);
    else if (m.t === "nodes") renderParts(m.list);
    else if (m.t === "ports") renderSet(m.list);
    else if (m.t === "you") {
      me = m.p; players = m.players;
      playerBtn.textContent = `Player ${me + 1}`;
      app.dataset.player = String(me);
      renderDeck();
    } else if (m.t === "info") {
      info = m;
      if (o.install && !installed && m.hash !== o.install.hash) {
        installed = true;
        send({ t: "install", kit: o.install.kit, hash: o.install.hash, game: o.install.game });
        showSay("Putting your kit's game on the set…");
      }
    }
  });

  // ---- wake
  wake.onclick = () => { audio(); buzz(20); send({ t: "wake" }); };

  // ---- player switch
  playerBtn.onclick = () => { buzz(); send({ t: "join", want: (me + 1) % 4 }); };

  // ---- joystick
  let pid: number | null = null, jx = 0, jy = 0, active = false;
  const placeKnob = () => { knob.style.transform = `translate(${jx * 50}%, ${-jy * 50}%)`; };
  const joyAt = (e: PointerEvent) => {
    const r = joy.getBoundingClientRect();
    const rad = r.width / 2 - knob.offsetWidth / 2 || 1;
    let x = (e.clientX - r.left - r.width / 2) / rad, y = -(e.clientY - r.top - r.height / 2) / rad;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    jx = x; jy = y; placeKnob();
  };
  joy.addEventListener("pointerdown", (e) => { e.preventDefault(); pid = e.pointerId; joy.setPointerCapture(pid); active = true; audio(); if (!awake) nudgeWake(); joyAt(e); });
  joy.addEventListener("pointermove", (e) => { if (e.pointerId === pid) joyAt(e); });
  const release = () => { pid = null; active = false; jx = 0; jy = 0; placeKnob(); for (let i = 0; i < 3; i++) setTimeout(() => send({ t: "joy", p: me, x: 0, y: 0 }), i * 30); };
  joy.addEventListener("pointerup", release);
  joy.addEventListener("pointercancel", release);
  timers.push(setInterval(() => { if (active) send({ t: "joy", p: me, x: Math.round(jx * 100), y: Math.round(jy * 100) }); }, 50));

  // ---- menu
  function openMenu() {
    sheetCard.innerHTML = "";
    sheetCard.appendChild(h("p", "wbp-sheettitle", "Your set"));
    if (game && game.games.length > 1) {
      sheetCard.appendChild(h("p", "wbp-label", "Games on this set"));
      for (const g of game.games) {
        const b = h("button", `wbp-row ${g.id === game.id ? "sel" : ""}`, g.label);
        b.type = "button";
        b.onclick = () => { send({ t: "load", id: g.id }); closeMenu(); };
        sheetCard.appendChild(b);
      }
    }
    const test = h("button", "wbp-row", "Check every part (each one moves and lights once)");
    test.type = "button";
    test.onclick = () => { send({ t: "test" }); closeMenu(); };
    const mute = h("button", "wbp-row", isMuted() ? "Turn phone sounds on" : "Turn phone sounds off");
    mute.type = "button";
    mute.onclick = () => { setMuted(!isMuted()); closeMenu(); };
    sheetCard.append(test, mute);
    if (o.onConnectReal) {
      const real = h("button", "wbp-row", "Connect my real set");
      real.type = "button";
      real.onclick = () => { closeMenu(); o.onConnectReal!(); };
      sheetCard.appendChild(real);
    }
    if (o.firmware) sheetCard.appendChild(firmwareBox());
    const about = h("p", "wbp-small", info ? `Set ${info.kit || "-"}${info.order ? ` · order ${info.order}` : ""} · firmware ${info.fw}` : "");
    sheetCard.appendChild(about);
    if (o.home) { const a = h("a", "wbp-row", "Wishbrick"); a.href = o.home; sheetCard.appendChild(a); }
    const close = h("button", "wbp-close", "Close");
    close.type = "button";
    close.onclick = closeMenu;
    sheetCard.appendChild(close);
    sheet.hidden = false;
  }
  function closeMenu() { sheet.hidden = true; }
  menuBtn.onclick = openMenu;
  sheet.onclick = (e) => { if (e.target === sheet) closeMenu(); };

  function firmwareBox(): El {
    const box = h("div", "wbp-fw");
    box.append(h("p", "wbp-label", "Update the Heart's firmware"), h("p", "wbp-small", "Pick the .bin file you saved from Wishbrick. Keep the set switched on until it restarts."));
    const input = h("input") as HTMLInputElement;
    input.type = "file"; input.accept = ".bin,application/octet-stream";
    const bar = h("progress") as HTMLProgressElement;
    bar.max = 100; bar.value = 0; bar.hidden = true;
    const out = h("p", "wbp-small");
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return;
      const fd = new FormData();
      fd.append("firmware", f, f.name);
      const x = new XMLHttpRequest();
      x.open("POST", "/update");
      bar.hidden = false;
      x.upload.onprogress = (e) => { if (e.lengthComputable) bar.value = Math.round((e.loaded / e.total) * 100); };
      x.onload = () => { out.textContent = x.status === 200 ? "Updated. The Heart is restarting; this page reconnects by itself." : `The Heart said no: ${x.responseText || x.status}`; };
      x.onerror = () => { out.textContent = "Lost the set during the update. Switch it off and on, then try again."; };
      x.send(fd);
      out.textContent = "Sending…";
    };
    box.append(input, bar, out);
    return box;
  }

  return {
    destroy() {
      timers.forEach(clearInterval);
      if (lostTimer) clearTimeout(lostTimer);
      o.link.close();
      root.innerHTML = "";
    },
  };
}
