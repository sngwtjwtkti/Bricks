/**
 * Entry point for the page the Heart serves at http://192.168.4.1/ (bundled by
 * scripts/build-controller.mts into firmware/waku_node/waku_page.h). Same controller as the site,
 * talking to the real Heart over its WebSocket.
 */
import { mountController } from "./controller";
import { readHandoff } from "./handoff";
import { wsLink } from "./link";

declare const __SITE__: string;

const hand = readHandoff(location.hash);
const q = Number(new URLSearchParams(location.search).get("p"));
const want = hand?.player ?? (q >= 2 && q <= 4 ? q - 1 : 0);
if (hand) history.replaceState(null, "", location.pathname + location.search);
const link = wsLink(`ws://${location.hostname || "192.168.4.1"}:81/`);
mountController(document.getElementById("app")!, { link, install: hand, want, firmware: true, home: `${__SITE__}/play` });
