"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { PlayKit } from "@/lib/play/kits";
import { mountController } from "@/lib/play/controller";
import { SimHeart } from "@/lib/play/engine";
import { simLink } from "@/lib/play/link";
import { handoffUrl } from "@/lib/play/handoff";
import { deckFor, iconFor } from "@/lib/play/layout";

type Tab = "try" | "connect";

/** One kit: try the controls on a simulated set, or hand the kit's game to the real Heart. */
export default function PlayKitView({ kit, startOn }: { kit: PlayKit; startOn: Tab }) {
  const [tab, setTab] = useState<Tab>(startOn);
  const ref = useRef<HTMLDivElement>(null);
  const deck = useMemo(() => deckFor(kit.game, 0), [kit.game]);
  const buttons = [deck.hero, ...deck.buttons].filter(Boolean);

  // The simulated set, running the kit's own game file
  useEffect(() => {
    if (tab !== "try" || !ref.current) return;
    const sim = new SimHeart({ kit: kit.id, games: [{ id: "kit", label: kit.title, game: kit.game, nodes: kit.nodes }] });
    const ctl = mountController(ref.current, { link: simLink(sim), sim, onConnectReal: () => setTab("connect") });
    return () => ctl.destroy();
  }, [tab, kit]);

  // Keep this page on the phone, so it still opens once the phone is on the set's Wi-Fi (no internet there)
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-28 pt-4">
      <Link href="/play" className="text-sm font-bold text-wish-700">← All kits</Link>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-tight text-ink-900">{kit.title}</h1>
      <p className="mt-1 text-[15px] text-ink-600">{kit.blurb}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {deck.joystick && <span className="rounded-full bg-wish-100 px-2.5 py-1 text-xs font-bold text-wish-900">🕹️ Joystick</span>}
        {buttons.map((b) => <span key={b!.id} className="rounded-full bg-sun-100 px-2.5 py-1 text-xs font-bold text-ink-900">{iconFor(b!)} {b!.label}</span>)}
        {deck.sliders.map((s) => <span key={s.id} className="rounded-full bg-mint-50 px-2.5 py-1 text-xs font-bold text-mint-700">🎚️ {s.label}</span>)}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-ink-900/5 p-1" role="tablist">
        {(["try", "connect"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-full px-3 py-2.5 text-[15px] font-extrabold ${tab === t ? "bg-white text-ink-900 shadow" : "text-ink-500"}`}>
            {t === "try" ? "Try it here" : "Connect your set"}
          </button>
        ))}
      </div>

      {tab === "try" ? (
        <div className="mt-4 overflow-hidden rounded-[2rem] shadow-[0_10px_40px_#161a3033]">
          <div ref={ref} />
        </div>
      ) : (
        <Connect kit={kit} />
      )}
    </div>
  );
}

function Connect({ kit }: { kit: PlayKit }) {
  const url = useMemo(() => handoffUrl(kit.id, kit.game), [kit]);
  const url2 = useMemo(() => handoffUrl(kit.id, kit.game, { player: 1 }), [kit]);
  const twoPlayer = kit.game.drive.some((d) => d.player > 0);
  const handBuilt = kit.id === "kickoff" || kit.id === "santa";
  return (
    <div className="mt-4 space-y-3">
      <ol className="space-y-3">
        <Step n={1} title="Switch on the set">
          Plug the Heart (the part with the long USB cable) into its power bank or a USB charger, then switch on every other part. Each one finds the Heart by itself.
        </Step>
        <Step n={2} title="Join the set's Wi-Fi on this phone">
          {handBuilt ? (
            <>Open Wi-Fi settings and join <b>WAKU-HEART</b>, password <b>wakeitup</b>.</>
          ) : (
            <>Scan the Wi-Fi code on the card in your box with the camera, or join the network on the card by hand. Its name starts with <b>WISH-</b>{kit.orderNumber ? <> and ends with the last 4 of order {kit.orderNumber}</> : null}.</>
          )}{" "}
          Your phone may warn that this Wi-Fi has no internet. That's expected: stay on it.
        </Step>
        <Step n={3} title="Open the controller">
          Come back to this page and tap the button. It opens the controller that lives on the set and puts this kit's game on it.
          <a href={url} className="btn-brick mt-3 px-4 py-3 text-center text-[17px]" style={{ display: "flex", width: "100%", justifyContent: "center" }}>Open the controller</a>
          {twoPlayer && (
            <a href={url2} className="mt-2 block rounded-xl border-2 border-ink-900 bg-white px-4 py-2.5 text-center font-extrabold text-ink-900 shadow-[0_3px_0_var(--color-ink-900)]">
              I'm player 2 (on a second phone)
            </a>
          )}
        </Step>
      </ol>
      <div className="plate space-y-1.5 p-4 text-sm text-ink-700">
        <p className="font-bold text-ink-900">Good to know</p>
        <p>Add this page to your home screen: it opens without internet, so step 3 works on the set's Wi-Fi.</p>
        <p>Already on the set's Wi-Fi? You can also type <b>192.168.4.1</b> into the browser.</p>
        <p>The ⋯ menu on the set's controller checks every part, switches games, and updates the Heart's firmware.</p>
        <p>Nothing happens when you tap? Make sure the Heart's light is on and the phone is still on the set's Wi-Fi, then tap Open the controller again.</p>
      </div>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="plate flex gap-3 p-4">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-coral-500 font-display text-lg font-extrabold text-white">{n}</span>
      <div className="min-w-0 flex-1 text-[15px] text-ink-700">
        <p className="font-display text-[18px] font-bold text-ink-900">{title}</p>
        <div className="mt-0.5">{children}</div>
      </div>
    </li>
  );
}
