// ============================================================================
//  WAKU Engine v0 - the phone controller page (served by the Heart)
//  Join the Wi-Fi "WAKU-HEART", then open http://192.168.4.1 on your phone.
// ============================================================================
#pragma once

static const char CONTROLLER_HTML[] PROGMEM = R"HTML(<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>WAKU controller</title>
<style>
:root{--bg:#0B0D24;--p:#12153A;--l:#262A57;--ink:#FFF6EC;--mut:#C9CBE6;--or:#FF5B22;--gl:#2EE6FF;--sun:#FFC933}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;user-select:none}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.4 system-ui,sans-serif;padding:14px;padding-bottom:40px}
h1{font-size:24px;margin:0;font-weight:900;letter-spacing:-.02em}
.top{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.dot{width:12px;height:12px;border-radius:6px;background:#a33}.dot.on{background:#3d3}
#st{color:var(--mut);font-size:14px}
select,button{font:inherit;font-weight:800;color:inherit;border:0;border-radius:14px;min-height:48px;padding:0 16px;background:var(--l)}
select{width:100%;margin-bottom:12px;background:var(--p)}
#wake{width:100%;min-height:64px;background:var(--or);color:var(--bg);font-size:20px;margin-bottom:12px}
.card{background:var(--p);border-radius:18px;padding:14px;margin-bottom:12px}
#ctl{display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between}
#joy{width:190px;height:190px;border-radius:50%;background:radial-gradient(circle,#1d2260,#0d1036);position:relative;touch-action:none;flex:none}
#knob{position:absolute;width:76px;height:76px;border-radius:50%;background:var(--gl);left:57px;top:57px;box-shadow:0 0 24px #2ee6ff88}
#btns{display:grid;gap:10px;flex:1;min-width:140px}
#btns button.big{min-height:76px;background:var(--or);color:var(--bg);font-size:20px}
#btns button[aria-pressed=true]{background:var(--gl);color:var(--bg)}
#score{font-size:22px;font-weight:900}
#parts{display:grid;gap:6px;font-size:14px}
#parts div{display:flex;justify-content:space-between;color:var(--mut)}
#parts b{color:var(--ink)}
#log{font-size:14px;color:var(--mut);max-height:140px;overflow:auto}
</style></head><body>
<div class="top"><h1>WAKU</h1><span class="dot" id="dot"></span><span id="st">connecting…</span></div>
<select id="game" aria-label="Game"></select>
<button id="wake">Wake it up</button>
<div class="card"><div id="ctl"><div id="joy" hidden><div id="knob"></div></div><div id="btns"></div></div></div>
<div class="card"><div id="score">Score</div></div>
<div class="card"><b>Parts online</b><div id="parts"></div></div>
<div class="card"><b>What just happened</b><div id="log"></div></div>
<script>
{
const $=id=>document.getElementById(id);let ws,awake=false,joy={x:0,y:0,active:false},player=0;
const P2=new URLSearchParams(location.search).get('p')==='2';  // second phone: http://192.168.4.1/?p=2
function send(o){if(ws&&ws.readyState===1)ws.send(JSON.stringify(o));}
function log(m){const d=document.createElement('div');d.textContent=m;$('log').prepend(d);}
let AC;function ac(){try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();}catch(e){}return AC;}
function tone(f,t0,d,type,v){const a=ac();if(!a)return;const o=a.createOscillator(),g=a.createGain();o.type=type||'sine';o.frequency.value=f;g.gain.setValueAtTime(0,a.currentTime+t0);g.gain.linearRampToValueAtTime(v||.2,a.currentTime+t0+.02);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+t0+d);o.connect(g).connect(a.destination);o.start(a.currentTime+t0);o.stop(a.currentTime+t0+d+.05);}
function noise(){const a=ac();if(!a)return;const n=a.sampleRate*1.4,b=a.createBuffer(1,n,a.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.min(1,i/3000)*(1-i/n);const s=a.createBufferSource(),f=a.createBiquadFilter();f.type='bandpass';f.frequency.value=900;s.buffer=b;s.connect(f).connect(a.destination);s.start();}
const SOUNDS={wake:()=>{tone(1800,0,.06,'square',.08);tone(523,.15,.5);tone(659,.35,.5);tone(784,.55,.9);},kick:()=>tone(160,0,.12,'square',.25),
 goal:()=>{noise();tone(392,0,.3,'sawtooth',.1);tone(523,.25,.7,'sawtooth',.1);},bells:()=>[1319,1568,1760,1568,1319].forEach((f,i)=>tone(f,i*.12,.35,'triangle',.12)),
 hoho:()=>{try{const u=new SpeechSynthesisUtterance('Ho ho ho!');u.pitch=.3;u.rate=.8;speechSynthesis.speak(u);}catch(e){}},drop:()=>tone(700,0,.25,'triangle',.15),roar:()=>{noise();tone(90,0,.9,'sawtooth',.25);},spell:()=>[880,1175,1568,2093].forEach((f,i)=>tone(f,i*.08,.4,'sine',.12)),siren:()=>[0,.4,.8,1.2].forEach((t,i)=>tone(i%2?660:880,t,.38,'square',.08)),launch:()=>{noise();tone(120,0,1.5,'sawtooth',.15);},storm:()=>{noise();tone(70,0,1.2,'sawtooth',.2);},cheer:()=>{noise();}};
function buildControls(c){const b=$('btns');b.innerHTML='';$('joy').hidden=true;
  c.forEach(k=>{if(k.type==='joystick'){$('joy').hidden=false;player=P2?1:(k.player||0);return;}
    const e=document.createElement('button');e.textContent=k.label;if(k.big)e.className='big';if(k.toggle)e.setAttribute('aria-pressed','false');
    e.onclick=()=>{ac();if(k.toggle)e.setAttribute('aria-pressed',e.getAttribute('aria-pressed')!=='true');send({t:'btn',id:P2?k.id+'2':k.id});};b.appendChild(e);});}
function connect(){ws=new WebSocket('ws://'+location.hostname+':81/');
  ws.onopen=()=>{$('dot').className='dot on';$('st').textContent='connected to the Heart'+(P2?' · player 2':'');};
  ws.onclose=()=>{$('dot').className='dot';$('st').textContent='reconnecting…';setTimeout(connect,1000);};
  ws.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch(x){return;}
    if(m.t==='game'){const g=$('game');g.innerHTML='';m.games.forEach(x=>{const o=document.createElement('option');o.value=x.id;o.textContent=x.label;if(x.id===m.id)o.selected=true;g.appendChild(o);});buildControls(m.controls);}
    else if(m.t==='nodes'){$('parts').innerHTML='';m.list.forEach(n=>{const d=document.createElement('div');const b=document.createElement('b');b.textContent=n.name;const s=document.createElement('span');s.textContent=n.on?('online · signal '+n.rssi+' dBm · '+n.ports+' ports'):'offline';d.append(b,s);$('parts').appendChild(d);});if(!m.list.length)$('parts').textContent='No parts yet. Switch them on.';}
    else if(m.t==='score'){const s=Object.entries(m.s).map(([k,v])=>k+' '+v).join(' · ');$('score').textContent=s||'Score';}
    else if(m.t==='sound'){(SOUNDS[m.n]||(()=>{}))();}
    else if(m.t==='say'){log(m.m);}
    else if(m.t==='awake'){awake=m.v;$('wake').hidden=awake;}};}
connect();
$('wake').onclick=()=>{ac();send({t:'wake'});};
$('game').onchange=e=>send({t:'load',id:e.target.value});
const J=$('joy'),K=$('knob');let pid=null;
function setK(x,y){K.style.left=(57+x*57)+'px';K.style.top=(57-y*57)+'px';}
function joyAt(e){const r=J.getBoundingClientRect();let x=(e.clientX-r.left-r.width/2)/(r.width/2-38),y=-(e.clientY-r.top-r.height/2)/(r.height/2-38);const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}joy.x=x;joy.y=y;setK(x,y);}
J.addEventListener('pointerdown',e=>{pid=e.pointerId;J.setPointerCapture(pid);joy.active=true;ac();joyAt(e);});
J.addEventListener('pointermove',e=>{if(e.pointerId===pid)joyAt(e);});
function rel(){joy={x:0,y:0,active:false};setK(0,0);for(let i=0;i<3;i++)setTimeout(()=>send({t:'joy',p:player,x:0,y:0}),i*30);}
J.addEventListener('pointerup',rel);J.addEventListener('pointercancel',rel);
setInterval(()=>{if(joy.active)send({t:'joy',p:player,x:Math.round(joy.x*100),y:Math.round(joy.y*100)});},50);
}
</script></body></html>)HTML";
