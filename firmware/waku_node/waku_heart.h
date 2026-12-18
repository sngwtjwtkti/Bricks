// ============================================================================
//  WAKU Engine v0 - the Heart
//
//  - Opens the Wi-Fi "WAKU-HEART" and serves the controller page to your phone
//  - Keeps a list of every part that says hello, and what ports it has
//  - Runs the current game: rules, loops, joystick driving, scores
//  - Streams every output to every part 50 times a second over ESP-NOW
// ============================================================================
#pragma once
#include <WiFi.h>
#include <WebServer.h>
#include <WebSocketsServer.h>
#include <ArduinoJson.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include "waku_config.h"
#include "waku_protocol.h"
#include "waku_games.h"
#include "waku_page.h"

static const uint8_t BCAST[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
static const uint8_t MAX_NODES = 12;
static const uint16_t STREAM_MS = 20, FX_RESEND_MS = 1500, NODE_TIMEOUT_MS = 3000, JOY_STALE_MS = 300;

struct NodeRec {
  bool used = false; char name[NAME_LEN] = {0};
  uint8_t n = 0; PortInfo ports[MAX_PORTS]; int16_t val[MAX_PORTS] = {0};
  uint8_t fx[MAX_PORTS] = {0}; uint32_t fxColor[MAX_PORTS] = {0};   // persistent light effects
  uint32_t lastSeen = 0, lastEvtSeq = 0xFFFFFFFF; int8_t rssi = 0;
};
static NodeRec nodes[MAX_NODES];

struct Pkt { uint8_t len; int8_t rssi; uint8_t data[250]; };
static QueueHandle_t rxq;

static WebServer http(80);
static WebSocketsServer ws(81);
static JsonDocument game;
static int gameIdx = 0;
static bool awake = false;
static uint32_t seqOut = 0;

struct Joy { int16_t x = 0, y = 0; uint32_t at = 0; };
static Joy joys[4];

struct Score { char team[12]; int pts; };
static Score scores[4]; static uint8_t nScores = 0;

struct Timer { bool used = false; uint32_t due = 0; JsonArrayConst list; };
static Timer timers[24];

// ---------------------------------------------------------------- helpers
static NodeRec* findNode(const char* name) {
  for (auto& r : nodes) if (r.used && !strncmp(r.name, name, NAME_LEN)) return &r;
  return nullptr;
}
static NodeRec* findOrAdd(const char* name) {
  NodeRec* r = findNode(name); if (r) return r;
  for (auto& x : nodes) if (!x.used) { x = NodeRec(); x.used = true; strncpy(x.name, name, NAME_LEN - 1); return &x; }
  return nullptr;
}
static int portIndex(NodeRec* r, const char* port) {
  if (!r) return -1;
  for (uint8_t i = 0; i < r->n; i++) if (!strncmp(r->ports[i].name, port, PNAME_LEN)) return i;
  return -1;
}
// "node.port" -> record + index
static bool resolve(const char* ref, NodeRec*& r, int& idx) {
  char node[NAME_LEN] = {0}; const char* dot = strchr(ref, '.'); if (!dot) return false;
  size_t len = min((size_t)(dot - ref), (size_t)NAME_LEN - 1); memcpy(node, ref, len);
  r = findNode(node); idx = portIndex(r, dot + 1); return r && idx >= 0;
}
static uint32_t parseColor(const char* s) { return (s && s[0] == '#') ? strtoul(s + 1, nullptr, 16) : 0; }
static uint8_t parseFx(const char* s) {
  if (!s) return FX_OFF;
  if (!strcmp(s, "solid")) return FX_SOLID;   if (!strcmp(s, "flash")) return FX_FLASH;
  if (!strcmp(s, "sweep")) return FX_SWEEP;   if (!strcmp(s, "rainbow")) return FX_RAINBOW;
  if (!strcmp(s, "breathe")) return FX_BREATHE; return FX_OFF;
}

static void wsSend(JsonDocument& d) { String s; serializeJson(d, s); ws.broadcastTXT(s); }
static void say(const char* m) { JsonDocument d; d["t"] = "say"; d["m"] = m; wsSend(d); Serial.println(m); }
static void sound(const char* n) { JsonDocument d; d["t"] = "sound"; d["n"] = n; wsSend(d); }

static void sendFx(NodeRec* r, int idx, uint8_t fx, uint32_t color, uint16_t ms) {
  MsgFx m; fillHdr(m.h, MSG_FX, r->name, ++seqOut); m.port = idx; m.fx = fx; m.color = color; m.ms = ms;
  esp_now_send(BCAST, (uint8_t*)&m, sizeof(m));
}

static void sendText(NodeRec* r, int idx, const char* text, uint8_t size) {
  MsgText m; memset(&m, 0, sizeof(m)); fillHdr(m.h, MSG_TEXT, r->name, ++seqOut);
  m.port = idx; m.size = size; strncpy(m.text, text, sizeof(m.text) - 1);
  esp_now_send(BCAST, (uint8_t*)&m, sizeof(m));
}

// Every screen port named "score" shows the score
static void scoreToScreens() {
  char t[48] = {0};
  for (uint8_t i = 0; i < nScores; i++) { char part[12]; snprintf(part, sizeof(part), i ? " - %d" : "%d", scores[i].pts); strncat(t, part, sizeof(t) - strlen(t) - 1); }
  for (auto& r : nodes) if (r.used) for (uint8_t i = 0; i < r.n; i++)
    if (r.ports[i].type == P_DISPLAY && !strncmp(r.ports[i].name, "score", PNAME_LEN)) sendText(&r, i, nScores ? t : "0 - 0", 3);
}

static void sendScore() {
  JsonDocument d; d["t"] = "score"; JsonObject s = d["s"].to<JsonObject>();
  for (uint8_t i = 0; i < nScores; i++) s[scores[i].team] = scores[i].pts;
  wsSend(d);
}
static void addScore(const char* team, int pts) {
  for (uint8_t i = 0; i < nScores; i++) if (!strcmp(scores[i].team, team)) { scores[i].pts += pts; sendScore(); scoreToScreens(); return; }
  if (nScores < 4) { strncpy(scores[nScores].team, team, 11); scores[nScores].pts = pts; nScores++; }
  sendScore(); scoreToScreens();
}

// ---------------------------------------------------------------- rules engine
static void runList(JsonArrayConst list);

static void runAction(JsonArrayConst a) {
  const char* op = a[0] | "";
  NodeRec* r = nullptr; int idx = -1;
  if (!strcmp(op, "set")) {
    if (resolve(a[1] | "", r, idx)) r->val[idx] = a[2] | 0;
  } else if (!strcmp(op, "toggle")) {
    if (resolve(a[1] | "", r, idx)) r->val[idx] = r->val[idx] ? 0 : (a[2] | 1);
  } else if (!strcmp(op, "play")) {           // ["play","node.port",track] -> the set's own speaker
    if (resolve(a[1] | "", r, idx)) {
      r->val[idx] = a[2] | 1;
      for (auto& t : timers) if (!t.used) { t.used = true; t.due = millis() + 300; t.list = a; break; }
    }
  } else if (!strcmp(op, "text")) {           // ["text","node.port","GOAL!",size]
    if (resolve(a[1] | "", r, idx)) sendText(r, idx, a[2] | "", a[3] | 2);
  } else if (!strcmp(op, "pulse")) {          // ["pulse","node.port",value,ms,after]
    if (resolve(a[1] | "", r, idx)) {
      r->val[idx] = a[2] | 0;
      for (auto& t : timers) if (!t.used) { t.used = true; t.due = millis() + (a[3] | 200);
        // the "after" value is stored as a tiny synthetic action list inside the game document
        t.list = a; break; }
    }
  } else if (!strcmp(op, "fx")) {             // ["fx","node.port","flash","#RRGGBB",ms]
    if (resolve(a[1] | "", r, idx)) {
      uint8_t fx = parseFx(a[2] | "off"); uint32_t c = parseColor(a[3] | "#000000"); uint16_t ms = a[4] | 0;
      sendFx(r, idx, fx, c, ms);
      if (ms == 0) { r->fx[idx] = fx; r->fxColor[idx] = c; }   // remember, resend now and then
    }
  } else if (!strcmp(op, "score")) {
    addScore(a[1] | "team", a[2] | 1);
  } else if (!strcmp(op, "sound")) {
    sound(a[1] | "");
  } else if (!strcmp(op, "say")) {
    say(a[1] | "");
  } else if (!strcmp(op, "after")) {
    for (auto& t : timers) if (!t.used) { t.used = true; t.due = millis() + (a[1] | 0); t.list = a[2].as<JsonArrayConst>(); break; }
  }
}
static void runList(JsonArrayConst list) {
  for (JsonVariantConst v : list) runAction(v.as<JsonArrayConst>());
}
static void fire(const char* event) {
  for (JsonVariantConst rule : game["rules"].as<JsonArrayConst>())
    if (!strcmp(rule["on"] | "", event)) runList(rule["do"].as<JsonArrayConst>());
}
static void runTimers() {
  uint32_t now = millis();
  for (auto& t : timers) {
    if (!t.used || (int32_t)(now - t.due) < 0) continue;
    t.used = false;
    JsonArrayConst a = t.list;
    const char* op0 = a[0] | "";
    if (!strcmp(op0, "pulse") || !strcmp(op0, "play")) {   // end of a pulse: set the "after" value
      NodeRec* r; int idx; if (resolve(a[1] | "", r, idx)) r->val[idx] = a[4] | 0;
    } else runList(a);
  }
}

// ---------------------------------------------------------------- phone messages
static void sendGame() {
  JsonDocument d; d["t"] = "game"; d["id"] = GAMES[gameIdx].id; d["name"] = game["name"];
  d["controls"] = game["controls"];
  JsonArray gs = d["games"].to<JsonArray>();
  for (uint8_t i = 0; i < NGAMES; i++) { JsonObject o = gs.add<JsonObject>(); o["id"] = GAMES[i].id; o["label"] = GAMES[i].label; }
  wsSend(d);
  JsonDocument w; w["t"] = "awake"; w["v"] = awake; wsSend(w);
}
static void loadGame(int i) {
  if (i < 0 || i >= NGAMES) return;
  for (auto& t : timers) t.used = false;
  for (auto& r : nodes) if (r.used) { memset(r.val, 0, sizeof(r.val)); memset(r.fx, 0, sizeof(r.fx)); }
  game.clear();
  DeserializationError e = deserializeJson(game, GAMES[i].json);
  if (e) { Serial.printf("Game JSON error: %s\n", e.c_str()); return; }
  gameIdx = i; nScores = 0; awake = false;
  sendGame(); sendScore(); say("Game loaded. Tap Wake it up.");
}
static void sendNodes() {
  JsonDocument d; d["t"] = "nodes"; JsonArray l = d["list"].to<JsonArray>();
  for (auto& r : nodes) if (r.used) {
    JsonObject o = l.add<JsonObject>(); o["name"] = r.name; o["on"] = millis() - r.lastSeen < NODE_TIMEOUT_MS;
    o["rssi"] = r.rssi; o["ports"] = r.n;
  }
  wsSend(d);
}
static void onWs(uint8_t num, WStype_t type, uint8_t* payload, size_t len) {
  if (type == WStype_CONNECTED) { sendGame(); sendScore(); sendNodes(); return; }
  if (type != WStype_TEXT) return;
  JsonDocument m; if (deserializeJson(m, payload, len)) return;
  const char* t = m["t"] | "";
  if (!strcmp(t, "joy")) { int p = constrain(m["p"] | 0, 0, 3); joys[p].x = m["x"] | 0; joys[p].y = m["y"] | 0; joys[p].at = millis(); }
  else if (!strcmp(t, "btn")) { if (awake) { char ev[32]; snprintf(ev, sizeof(ev), "btn:%s", (const char*)(m["id"] | "")); fire(ev); } }
  else if (!strcmp(t, "wake")) { awake = true; fire("wake"); JsonDocument w; w["t"] = "awake"; w["v"] = true; wsSend(w); }
  else if (!strcmp(t, "load")) { const char* id = m["id"] | ""; for (uint8_t i = 0; i < NGAMES; i++) if (!strcmp(GAMES[i].id, id)) loadGame(i); }
}

// ---------------------------------------------------------------- radio
static void onRecv(const esp_now_recv_info_t* info, const uint8_t* data, int len) {
  if (len < (int)sizeof(Hdr) || len > 250) return;
  Pkt p; p.len = len; p.rssi = info && info->rx_ctrl ? info->rx_ctrl->rssi : 0; memcpy(p.data, data, len);
  xQueueSend(rxq, &p, 0);
}
static void handlePacket(const Pkt& p) {
  const Hdr* h = (const Hdr*)p.data; if (h->magic != WAKU_MAGIC || h->ver != WAKU_VER) return;
  char name[NAME_LEN]; memcpy(name, h->node, NAME_LEN); name[NAME_LEN - 1] = 0;
  if (h->type == MSG_HELLO) {
    const MsgHello* m = (const MsgHello*)p.data; NodeRec* r = findOrAdd(name); if (!r) return;
    bool isNew = millis() - r->lastSeen > NODE_TIMEOUT_MS || r->n == 0;
    r->n = min<uint8_t>(m->nports, MAX_PORTS); memcpy(r->ports, m->ports, sizeof(PortInfo) * r->n);
    r->lastSeen = millis(); r->rssi = p.rssi;
    if (isNew) { char s[64]; snprintf(s, sizeof(s), "%s joined with %d ports.", name, r->n); say(s); sendNodes();
      for (uint8_t i = 0; i < r->n; i++) if (r->fx[i]) sendFx(r, i, r->fx[i], r->fxColor[i], 0); }
  } else if (h->type == MSG_EVENT) {
    const MsgEvent* m = (const MsgEvent*)p.data; NodeRec* r = findNode(name); if (!r) return;
    r->lastSeen = millis(); r->rssi = p.rssi;
    if (m->h.seq == r->lastEvtSeq) return;             // the same event is sent 3 times
    r->lastEvtSeq = m->h.seq;
    if (m->port >= r->n || m->val != 1 || !awake) return;
    uint8_t pt = r->ports[m->port].type;
    char ev[40]; const char* kind = pt == P_BEAM ? "beam" : pt == P_TOUCH ? "touch" : pt == P_ANALOG ? "sensor" : "button";
    snprintf(ev, sizeof(ev), "%s:%s.%.*s", kind, name, PNAME_LEN, r->ports[m->port].name);
    fire(ev);
  }
}

// ---------------------------------------------------------------- streaming
static void streamStates() {
  uint32_t now = millis();
  for (auto& r : nodes) {
    if (!r.used || now - r.lastSeen > NODE_TIMEOUT_MS) continue;
    MsgState m; memset(&m, 0, sizeof(m)); fillHdr(m.h, MSG_STATE, r.name, ++seqOut); m.n = r.n;
    for (uint8_t i = 0; i < r.n; i++) m.val[i] = r.val[i];
    if (awake) {
      for (JsonVariantConst L : game["loops"].as<JsonArrayConst>()) {
        if (strcmp(L["node"] | "", r.name)) continue; int idx = portIndex(&r, L["port"] | ""); if (idx < 0) continue;
        float ph = (now % (uint32_t)(L["period"] | 2000)) / (float)(L["period"] | 2000);
        int lo = L["min"] | 0, hi = L["max"] | 180; m.val[idx] = lo + (hi - lo) * (0.5f + 0.5f * sinf(ph * TWO_PI));
      }
      for (JsonVariantConst D : game["drive"].as<JsonArrayConst>()) {
        if (strcmp(D["node"] | "", r.name)) continue;
        int p = constrain(D["player"] | 0, 0, 3); bool fresh = now - joys[p].at < JOY_STALE_MS;
        int x = fresh ? joys[p].x : 0, y = fresh ? joys[p].y : 0, sp = D["speed"] | 90;
        int L = constrain((y + x) * sp / 100, -100, 100), R = constrain((y - x) * sp / 100, -100, 100);
        int li = portIndex(&r, D["left"] | ""), ri = portIndex(&r, D["right"] | "");
        if (li >= 0) m.val[li] = L; if (ri >= 0) m.val[ri] = R;
      }
    } else {
      for (uint8_t i = 0; i < r.n; i++) if (r.ports[i].type == P_MOTOR) m.val[i] = 0;   // asleep: wheels still
    }
    esp_now_send(BCAST, (uint8_t*)&m, sizeof(Hdr) + 1 + 2 * MAX_PORTS);
  }
}
static void resendFx() {
  for (auto& r : nodes) if (r.used && millis() - r.lastSeen < NODE_TIMEOUT_MS)
    for (uint8_t i = 0; i < r.n; i++) if (r.fx[i]) sendFx(&r, i, r.fx[i], r.fxColor[i], 0);
}

// ---------------------------------------------------------------- setup / loop
static void heartSetup() {
  rxq = xQueueCreate(24, sizeof(Pkt));
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP(WAKU_AP_NAME, WAKU_AP_PASS, WAKU_CHANNEL);
  esp_wifi_set_ps(WIFI_PS_NONE);
  if (esp_now_init() != ESP_OK) { Serial.println("ESP-NOW failed"); return; }
  esp_now_peer_info_t peer = {}; memcpy(peer.peer_addr, BCAST, 6);
  peer.channel = WAKU_CHANNEL; peer.ifidx = WIFI_IF_AP; peer.encrypt = false; esp_now_add_peer(&peer);
  esp_now_register_recv_cb(onRecv);
  http.on("/", []() { http.send_P(200, "text/html", CONTROLLER_HTML); });
  http.onNotFound([]() { http.sendHeader("Location", "/"); http.send(302); });
  http.begin(); ws.begin(); ws.onEvent(onWs);
  loadGame(0);
  Serial.printf("Heart ready. Join Wi-Fi %s and open http://%s\n", WAKU_AP_NAME, WiFi.softAPIP().toString().c_str());
}
static void heartLoop() {
  static uint32_t tStream = 0, tFx = 0, tNodes = 0;
  http.handleClient(); ws.loop();
  Pkt p; while (xQueueReceive(rxq, &p, 0) == pdTRUE) handlePacket(p);
  runTimers();
  uint32_t now = millis();
  if (now - tStream >= STREAM_MS) { tStream = now; streamStates(); }
  if (now - tFx >= FX_RESEND_MS) { tFx = now; resendFx(); }
  if (now - tNodes >= 1000) { tNodes = now; sendNodes(); }
}
