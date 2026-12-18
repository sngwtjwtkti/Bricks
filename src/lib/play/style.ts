/** The controller's look ("Sunday light" brand, night mode for play). Plain CSS so the Heart can serve it too. */
export const CONTROLLER_CSS = `
.wb-play{--night:#161a30;--panel:#22284a;--line:#323a66;--paper:#fff6e9;--mut:#b9bedb;--sky:#2a9aec;--tan:#eb5a12;--sun:#ffc93c;--mint:#2fb36b;
 box-sizing:border-box;min-height:100%;background:radial-gradient(120% 70% at 50% 0%,#232a55 0%,var(--night) 60%);color:var(--paper);
 font:16px/1.35 var(--font-sans,"Figtree Variable"),ui-rounded,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
 padding:14px 14px calc(28px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:12px;
 -webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:manipulation}
:where(.wb-play) *{box-sizing:border-box}
:where(.wb-play) button{font:inherit;color:inherit;border:0;cursor:pointer}
.wb-play b,.wbp-wake,.wbp-hero,.wbp-btn,.wbp-team b{font-family:var(--font-display,"Gabarito Variable"),ui-rounded,system-ui,sans-serif}
.wbp-top{display:flex;align-items:center;gap:8px}
.wbp-title{flex:1;min-width:0}
.wbp-name{display:block;font-size:24px;font-weight:900;letter-spacing:-.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wbp-conn{display:flex;align-items:center;gap:6px;color:var(--mut);font-size:13px;font-weight:700}
.wbp-dot{width:10px;height:10px;border-radius:5px;background:var(--sun);box-shadow:0 0 0 3px #ffc93c33}
.wbp-dot.on{background:var(--mint);box-shadow:0 0 0 3px #2fb36b44}.wbp-dot.off{background:#e2322b;box-shadow:0 0 0 3px #e2322b44}
.wbp-chip{background:var(--panel);border:2px solid var(--line)!important;border-radius:999px;padding:8px 12px;font-weight:800;font-size:14px}
.wb-play[data-player="1"] .wbp-chip{background:var(--sky)}.wb-play[data-player="2"] .wbp-chip{background:var(--mint)}.wb-play[data-player="3"] .wbp-chip{background:#8b5cf6}
.wbp-round{width:44px;height:44px;border-radius:22px;background:var(--panel);font-size:22px;font-weight:900;line-height:1}
.wbp-hint{margin:0;background:#3a2a10;border:2px solid var(--sun);color:#ffe7a8;border-radius:16px;padding:10px 12px;font-size:14px;font-weight:700}
.wbp-score{display:flex;gap:10px;justify-content:center}
.wbp-team{flex:1;max-width:180px;display:flex;flex-direction:column;align-items:center;background:var(--panel);border-radius:20px;padding:6px 10px 8px;border-bottom:5px solid var(--team)}
.wbp-team b{font-size:40px;line-height:1.05;color:var(--team)}.wbp-team span{font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:var(--mut)}
.wbp-score0{font:900 34px var(--font-display,system-ui);color:var(--mut)}
.wbp-wake{min-height:72px;border-radius:24px;background:var(--tan);color:#fff;font-size:24px;font-weight:900;box-shadow:0 6px 0 #a63c08,0 10px 30px #eb5a1255;transition:transform .08s}
.wbp-wake:active{transform:translateY(4px);box-shadow:0 2px 0 #a63c08}
.wbp-wake.nudge{animation:wbp-nudge .45s}
@keyframes wbp-nudge{20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}
.wbp-deck{display:grid;grid-template-columns:1fr;gap:16px;align-items:center;touch-action:none;transition:opacity .2s}
.wb-play:not(.awake) .wbp-deck{opacity:.55}
.wbp-joywrap{display:grid;place-items:center}
.wbp-joy{width:min(62vw,250px);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 50% 45%,#2c3570,#121633 70%);border:3px solid var(--line);position:relative;touch-action:none;display:grid;place-items:center;box-shadow:inset 0 6px 24px #0008}
.wbp-joy::before{content:"";position:absolute;inset:18%;border-radius:50%;border:2px dashed #ffffff1f}
.wbp-knob{width:40%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 35% 30%,#7cc6ff,var(--sky) 60%);box-shadow:0 6px 0 #1b6aa6,0 0 26px #2a9aec88;transition:transform .05s linear;pointer-events:none}
.wbp-actions{display:flex;flex-direction:column;gap:10px}
.wbp-hero{min-height:96px;border-radius:28px;background:var(--sun);color:var(--night);font-size:26px;font-weight:900;display:flex;align-items:center;justify-content:center;gap:10px;box-shadow:0 7px 0 #c99510}
.wbp-btns{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}
.wbp-btn{min-height:64px;border-radius:20px;background:var(--panel);border:2px solid var(--line)!important;font-size:17px;font-weight:800;display:flex;align-items:center;justify-content:center;gap:8px;padding:6px 10px;box-shadow:0 5px 0 #0c0f24}
.wbp-btn[aria-pressed=true]{background:var(--sky);border-color:#7cc6ff!important;color:#fff;box-shadow:0 5px 0 #1b6aa6}
.wbp-hero.hit,.wbp-btn.hit{transform:translateY(4px);box-shadow:0 1px 0 #0c0f24;filter:brightness(1.15)}
.wbp-ico{font-size:1.3em;line-height:1}
.wbp-sliders{display:grid;gap:8px}
.wbp-slider{display:grid;gap:4px;background:var(--panel);border-radius:16px;padding:10px 12px;font-weight:800;font-size:14px}
.wbp-slider input{width:100%;accent-color:var(--sun);height:32px}
.wbp-empty{margin:0;color:var(--mut);font-size:14px;font-weight:700;text-align:center}
.wbp-say{margin:0;min-height:24px;text-align:center;font-weight:800;color:var(--sun)}
.wbp-say.pop{animation:wbp-pop .35s}
@keyframes wbp-pop{0%{transform:scale(.9);opacity:.3}100%{transform:none;opacity:1}}
.wbp-label{margin:0 0 6px;font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut)}
.wbp-parts,.wbp-set{background:#1c2142;border-radius:20px;padding:12px}
.wbp-partlist{display:flex;flex-wrap:wrap;gap:6px}
.wbp-part{display:inline-flex;align-items:center;gap:6px;background:var(--panel);border-radius:999px;padding:5px 10px;font-size:13px;font-weight:800;color:var(--mut)}
.wbp-part.on{color:var(--paper)}
.wbp-bars{width:14px;height:12px;background:linear-gradient(90deg,var(--c1,#555) 0 26%,transparent 26% 37%,var(--c2,#555) 37% 63%,transparent 63% 74%,var(--c3,#555) 74%);clip-path:polygon(0 100%,100% 0,100% 100%)}
.wbp-bars.b1{--c1:var(--sun)}.wbp-bars.b2{--c1:var(--mint);--c2:var(--mint)}.wbp-bars.b3{--c1:var(--mint);--c2:var(--mint);--c3:var(--mint)}
.wbp-setgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.wbp-node{background:var(--panel);border-radius:14px;padding:8px 10px;display:grid;gap:5px;font-size:13px;align-content:start}
.wbp-node>b{font-size:15px}
.wbp-port{display:grid;grid-template-columns:28px 1fr auto;align-items:center;gap:6px;color:var(--mut)}
.wbp-pname{font-weight:800;color:var(--paper)}.wbp-pval{font-size:12px;text-align:right}
.wbp-vis{display:flex;gap:2px;align-items:center;justify-content:center;width:28px;height:22px}
.k-leds .wbp-vis i{width:5px;height:5px;border-radius:3px;background:var(--c,#000);box-shadow:0 0 6px var(--c,#000)}
.k-leds .wbp-vis[data-fx=off] i{background:#333;box-shadow:none}
.k-leds .wbp-vis[data-fx=flash] i{animation:wbp-blink .25s steps(2) infinite}
.k-leds .wbp-vis[data-fx=breathe] i{animation:wbp-breathe 2s ease-in-out infinite}
.k-leds .wbp-vis[data-fx=rainbow] i{animation:wbp-rain 1.5s linear infinite}
.k-leds .wbp-vis[data-fx=sweep] i{animation:wbp-blink .6s steps(2) infinite}
.k-leds .wbp-vis[data-fx=sweep] i:nth-child(2n){animation-delay:.3s}
@keyframes wbp-blink{50%{opacity:.15}}@keyframes wbp-breathe{50%{opacity:.35}}
@keyframes wbp-rain{0%{background:#e2322b}25%{background:#ffc93c}50%{background:#2fb36b}75%{background:#2a9aec}100%{background:#e2322b}}
.wbp-wheel{width:20px;height:20px;border-radius:50%;border:4px dotted var(--sky);transition:transform .1s linear}
.wbp-arm{width:20px;height:4px;border-radius:2px;background:var(--sun);transform-origin:0 50%;margin-left:10px;transition:transform .1s linear}
.k-switch .wbp-vis::before,.k-light .wbp-vis::before,.k-sound .wbp-vis::before{content:"";width:12px;height:12px;border-radius:6px;background:#333}
.lit .wbp-vis::before{background:var(--sun)!important;box-shadow:0 0 10px var(--sun)}
.k-display .wbp-pval{font-family:ui-monospace,monospace;background:#000;color:#7cf;border-radius:4px;padding:0 4px}
.wbp-sensors{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.wbp-sensor{background:var(--mint);color:#fff;border-radius:999px;padding:8px 12px;font-weight:800;font-size:13px;box-shadow:0 3px 0 #1f7a49}
.wbp-sheet{position:fixed;inset:0;background:#0009;display:flex;align-items:flex-end;justify-content:center;z-index:60}
.wbp-sheetcard{width:100%;max-width:520px;max-height:85vh;overflow:auto;background:#1c2142;border-radius:24px 24px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom));display:grid;gap:8px}
.wbp-sheettitle{margin:0;font:900 20px var(--font-display,system-ui)}
.wbp-row{display:block;text-align:left;text-decoration:none;color:var(--paper);background:var(--panel);border-radius:14px;padding:12px 14px;font-weight:800;font-size:15px}
.wbp-row.sel{outline:3px solid var(--sky)}
.wbp-small{margin:0;font-size:12px;color:var(--mut)}
.wbp-fw{display:grid;gap:6px;background:var(--panel);border-radius:14px;padding:12px}
.wbp-fw progress{width:100%}
.wbp-close{background:var(--paper);color:var(--night);border-radius:14px;padding:12px;font-weight:900}
@media (orientation:landscape) and (min-width:560px){
 .wbp-deck{grid-template-columns:auto 1fr}.wbp-deck.nojoy{grid-template-columns:1fr}
 .wbp-joy{width:min(42vh,250px)}
}
`;
