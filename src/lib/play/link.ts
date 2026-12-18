/** The two ways the controller reaches a Heart: the real one over Wi-Fi, or the simulated one in the page. */
import type { FromHeart, HeartLink, ToHeart } from "./protocol";
import type { SimHeart } from "./engine";

/** The real Heart: WebSocket on port 81, reconnects by itself (the set may be switched off and on). */
export function wsLink(url: string): HeartLink {
  let ws: WebSocket | null = null;
  let closed = false;
  const msg: ((m: FromHeart) => void)[] = [];
  const st: ((s: "connecting" | "open" | "closed") => void)[] = [];
  const queue: ToHeart[] = [];
  const set = (s: "connecting" | "open" | "closed") => st.forEach((f) => f(s));
  const open = () => {
    if (closed) return;
    set("connecting");
    ws = new WebSocket(url);
    ws.onopen = () => { set("open"); while (queue.length) ws!.send(JSON.stringify(queue.shift())); };
    ws.onclose = () => { set("closed"); if (!closed) setTimeout(open, 1000); };
    ws.onerror = () => ws?.close();
    ws.onmessage = (e) => { let m: FromHeart; try { m = JSON.parse(String(e.data)); } catch { return; } msg.forEach((f) => f(m)); };
  };
  setTimeout(open, 0);
  return {
    simulated: false,
    send(m) {
      if (ws && ws.readyState === 1) ws.send(JSON.stringify(m));
      else if (m.t !== "joy") { queue.push(m); if (queue.length > 20) queue.shift(); }
    },
    onMessage: (f) => void msg.push(f),
    onState: (f) => void st.push(f),
    close() { closed = true; ws?.close(); },
  };
}

/** The simulated Heart, with the same interface. */
export function simLink(sim: SimHeart): HeartLink {
  const msg: ((m: FromHeart) => void)[] = [];
  const st: ((s: "connecting" | "open" | "closed") => void)[] = [];
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    sim.connect((m) => msg.forEach((f) => f(m)));
    setTimeout(() => st.forEach((f) => f("open")), 0);
  };
  return {
    simulated: true,
    send: (m) => setTimeout(() => sim.receive(m), 0),
    onMessage: (f) => { msg.push(f); start(); },
    onState: (f) => void st.push(f),
    close: () => sim.disconnect(),
  };
}
