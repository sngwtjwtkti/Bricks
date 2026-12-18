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
#include <Preferences.h>
#include <Update.h>
#include "waku_config.h"
#include "waku_protocol.h"
#include "waku_games.h"
#include "waku_page.h"

// Filled in per order by production (living-kit-contract.md section 3); defaults for hand-built sets.
#ifndef WAKU_FW
  #define WAKU_FW "v0.2-dev"
#endif
#ifndef WAKU_KIT_ORDER
  #define WAKU_KIT_ORDER ""
#endif
#ifndef WAKU_KIT_ID
  #define WAKU_KIT_ID ""
#endif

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
static int gameIdx = 0;            // index in GAMES, or -1 = the game the phone installed ("kit")
static Preferences prefs;
static String kitGame, kitHash, kitId;   // installed from the phone, kept in flash
static const size_t KIT_GAME_MAX = 12000;
static int8_t slotOf[16];          // player slot per phone (WebSocket client number), -1 = none
static uint32_t testUntil = 0;     // self-test running until this time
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
// The Heart's own ports (waku_ports.h) live in the node table like any other part, as "self".
static NodeRec* self = nullptr;
static void selfRegister() {
  self = findOrAdd(NODE_NAME); if (!self) return;
  self->n = min<uint8_t>(NPORTS, MAX_PORTS);
  for (uint8_t i = 0; i < self->n; i++) {
    memset(&self->ports[i], 0, sizeof(PortInfo));
    strncpy(self->ports[i].name, PORTS[i].name, PNAME_LEN - 1); self->ports[i].type = PORTS[i].type; self->ports[i].count = PORTS[i].count;
  }
  self->lastSeen = millis();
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
  if (r == self) { portsFx(idx, fx, color, ms); return; }
  MsgFx m; fillHdr(m.h, MSG_FX, r->name, ++seqOut); m.port = idx; m.fx = fx; m.color = color; m.ms = ms;
  esp_now_send(BCAST, (uint8_t*)&m, sizeof(m));
}

static void sendText(NodeRec* r, int idx, const char* text, uint8_t size) {
  if (r == self) { portsText(idx, size, text); return; }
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
static bool listHasScore(JsonArrayConst list) {
  for (JsonVariantConst v : list) {
    const char* op = v[0] | "";
    if (!strcmp(op, "score")) return true;
    if (!strcmp(op, "after") && listHasScore(v[2].as<JsonArrayConst>())) return true;
  }
  return false;
}
static void sendGame() {
  JsonDocument d; d["t"] = "game"; d["id"] = gameIdx < 0 ? "kit" : GAMES[gameIdx].id; d["name"] = game["name"];
  d["controls"] = game["controls"]; d["drive"] = game["drive"];
  bool sc = false; for (JsonVariantConst r : game["rules"].as<JsonArrayConst>()) if (listHasScore(r["do"].as<JsonArrayConst>())) sc = true;
  d["score"] = sc;
  JsonArray gs = d["games"].to<JsonArray>();
  if (kitGame.length()) { JsonObject o = gs.add<JsonObject>(); o["id"] = "kit"; o["label"] = "Your kit"; }
  for (uint8_t i = 0; i < NGAMES; i++) { JsonObject o = gs.add<JsonObject>(); o["id"] = GAMES[i].id; o["label"] = GAMES[i].label; }
  wsSend(d);
  JsonDocument w; w["t"] = "awake"; w["v"] = awake; wsSend(w);
}
static void loadGame(int i) {
  if (i < -1 || i >= NGAMES || (i == -1 && !kitGame.length())) return;
  for (auto& t : timers) t.used = false;
  for (auto& r : nodes) if (r.used) { memset(r.val, 0, sizeof(r.val)); memset(r.fx, 0, sizeof(r.fx)); }
  game.clear();
  DeserializationError e = i < 0 ? deserializeJson(game, kitGame) : deserializeJson(game, GAMES[i].json);
  if (e) { Serial.printf("Game JSON error: %s\n", e.c_str()); if (i < 0) loadGame(0); return; }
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
static void sendInfo(int num = -1) {
  JsonDocument d; d["t"] = "info"; d["kit"] = kitId.length() ? kitId.c_str() : WAKU_KIT_ID; d["order"] = WAKU_KIT_ORDER;
  d["fw"] = WAKU_FW; d["ap"] = WAKU_AP_NAME; d["installed"] = gameIdx < 0 ? "kit" : GAMES[gameIdx].id; d["hash"] = kitHash;
  String s; serializeJson(d, s); if (num < 0) ws.broadcastTXT(s); else ws.sendTXT(num, s);
}
static bool hasRule(const char* ev) {
  for (JsonVariantConst r : game["rules"].as<JsonArrayConst>()) if (!strcmp(r["on"] | "", ev)) return true;
  return false;
}
// Each phone gets a player slot 0..3: first free, or the one it asks for if free.
static void joinPlayer(uint8_t num, int want) {
  if (num >= sizeof(slotOf)) return;
  bool taken[4] = {false, false, false, false};
  for (uint8_t i = 0; i < sizeof(slotOf); i++) if (i != num && slotOf[i] >= 0) taken[slotOf[i]] = true;
  int p = (want >= 0 && want < 4 && !taken[want]) ? want : -1;
  for (int i = 0; p < 0 && i < 4; i++) if (!taken[i]) p = i;
  if (p < 0) p = 0;   // more than 4 phones: they share player 1
  slotOf[num] = p;
  int players = 0; for (uint8_t i = 0; i < sizeof(slotOf); i++) if (slotOf[i] >= 0) players++;
  JsonDocument d; d["t"] = "you"; d["p"] = p; d["players"] = players; String s; serializeJson(d, s); ws.sendTXT(num, s);
}
// The phone hands over the kit's game file; keep it in flash and run it.
static void installKit(JsonVariantConst m) {
  String g; serializeJson(m["game"], g);
  if (g.length() < 20 || g.length() > KIT_GAME_MAX) { say("That game file is too big for the Heart."); return; }
  JsonDocument test; if (deserializeJson(test, g) || !test["rules"].is<JsonArrayConst>()) { say("That game file didn't read right."); return; }
  kitGame = g; kitHash = (const char*)(m["hash"] | ""); kitId = (const char*)(m["kit"] | "");
  prefs.begin("waku", false); prefs.putString("game", kitGame); prefs.putString("hash", kitHash); prefs.putString("kit", kitId); prefs.end();
  loadGame(-1); sendInfo(); say("Your kit's game is on the set now.");
}

static void onWs(uint8_t num, WStype_t type, uint8_t* payload, size_t len) {
  if (type == WStype_CONNECTED) { if (num < sizeof(slotOf)) slotOf[num] = -1; sendInfo(num); sendGame(); sendScore(); sendNodes(); return; }
  if (type == WStype_DISCONNECTED) { if (num < sizeof(slotOf)) slotOf[num] = -1; return; }
  if (type != WStype_TEXT) return;
  JsonDocument m; if (deserializeJson(m, payload, len)) return;
  const char* t = m["t"] | "";
  int mine = num < sizeof(slotOf) && slotOf[num] >= 0 ? slotOf[num] : 0;
  if (!strcmp(t, "joy")) { int p = constrain(m["p"] | mine, 0, 3); joys[p].x = m["x"] | 0; joys[p].y = m["y"] | 0; joys[p].at = millis(); }
  else if (!strcmp(t, "btn")) {
    if (awake) {
      int p = constrain(m["p"] | 0, 0, 3);   // the old page sends no p and adds "2" to the id itself
      char ev[40]; snprintf(ev, sizeof(ev), "btn:%s", (const char*)(m["id"] | ""));
      if (p > 0) { char own[40]; snprintf(own, sizeof(own), "%s%d", ev, p + 1); if (hasRule(own)) strcpy(ev, own); }
      fire(ev);
    }
  }
  else if (!strcmp(t, "hello")) sendInfo(num);
  else if (!strcmp(t, "join")) joinPlayer(num, m["want"] | -1);
  else if (!strcmp(t, "install")) installKit(m.as<JsonVariantConst>());
  else if (!strcmp(t, "test")) { testUntil = millis() + 1500; say("Self-test: every part moves and lights up once.");
    for (auto& r : nodes) if (r.used) for (uint8_t i = 0; i < r.n; i++) if (r.ports[i].type == P_LEDS) sendFx(&r, i, FX_FLASH, 0xFFFFFF, 1200); }
  else if (!strcmp(t, "val")) {   // a slider: {type:"slider", id, target:"node.port", min, max}
    if (awake) for (JsonVariantConst c : game["controls"].as<JsonArrayConst>()) {
      if (strcmp(c["type"] | "", "slider") || strcmp(c["id"] | "", m["id"] | "")) continue;
      NodeRec* r; int idx; if (resolve(c["target"] | "", r, idx)) r->val[idx] = constrain((int)(m["v"] | 0), (int)(c["min"] | 0), (int)(c["max"] | 180));
    }
  }
  else if (!strcmp(t, "wake")) { awake = true; fire("wake"); JsonDocument w; w["t"] = "awake"; w["v"] = true; wsSend(w); }
  else if (!strcmp(t, "load")) { const char* id = m["id"] | ""; if (!strcmp(id, "kit")) loadGame(-1); for (uint8_t i = 0; i < NGAMES; i++) if (!strcmp(GAMES[i].id, id)) loadGame(i); sendInfo(); }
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
    if ((int32_t)(testUntil - now) > 0) {    // self-test: 3 steps of 500 ms, every output once
      uint8_t ph = (testUntil - now) / 500;   // 2, 1, 0
      for (uint8_t i = 0; i < r.n; i++) {
        uint8_t k = r.ports[i].type;
        if (k == P_SERVO) m.val[i] = ph == 2 ? 120 : ph == 1 ? 60 : 90;
        else if (k == P_MOTOR) m.val[i] = ph == 2 ? 40 : ph == 1 ? -40 : 0;
        else if (k == P_SWITCH || k == P_LIGHT) m.val[i] = ph == 1 ? 1 : 0;
      }
    }
    if (&r == self) { r.lastSeen = now; portsApply(m.val, m.n); continue; }   // the Heart's own ports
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
  for (auto& s : slotOf) s = -1;
  prefs.begin("waku", true); kitGame = prefs.getString("game", ""); kitHash = prefs.getString("hash", ""); kitId = prefs.getString("kit", ""); prefs.end();
  http.on("/", []() {
    http.sendHeader("Content-Encoding", "gzip"); http.sendHeader("Cache-Control", "no-cache");
    http.send_P(200, "text/html", (const char*)CONTROLLER_HTML_GZ, CONTROLLER_HTML_GZ_LEN);
  });
  // Firmware update from the controller page: POST /update with the .bin as a file field.
  http.on("/update", HTTP_POST, []() {
    bool ok = !Update.hasError();
    http.sendHeader("Connection", "close"); http.send(ok ? 200 : 500, "text/plain", ok ? "OK" : Update.errorString());
    if (ok) { delay(300); ESP.restart(); }
  }, []() {
    HTTPUpload& u = http.upload();
    if (u.status == UPLOAD_FILE_START) { awake = false; if (!Update.begin(UPDATE_SIZE_UNKNOWN)) Update.printError(Serial); }
    else if (u.status == UPLOAD_FILE_WRITE) { if (Update.write(u.buf, u.currentSize) != u.currentSize) Update.printError(Serial); }
    else if (u.status == UPLOAD_FILE_END) { if (!Update.end(true)) Update.printError(Serial); }
    else if (u.status == UPLOAD_FILE_ABORTED) Update.abort();
  });
  http.onNotFound([]() { http.sendHeader("Location", "/"); http.send(302); });
  http.begin(); ws.begin(); ws.onEvent(onWs);
  selfRegister();
  loadGame(kitGame.length() ? -1 : 0);
  Serial.printf("Heart ready. Join Wi-Fi %s and open http://%s\n", WAKU_AP_NAME, WiFi.softAPIP().toString().c_str());
}
static void heartLoop() {
  static uint32_t tStream = 0, tFx = 0, tNodes = 0, tLeds = 0;
  http.handleClient(); ws.loop();
  Pkt p; while (xQueueReceive(rxq, &p, 0) == pdTRUE) handlePacket(p);
  // the Heart's own sensors fire events like any part's
  int16_t v; int port = portsPollInputs(v);
  if (port >= 0 && v == 1 && awake && self) {
    uint8_t pt = PORTS[port].type;
    char ev[40]; const char* kind = pt == P_BEAM ? "beam" : pt == P_TOUCH ? "touch" : pt == P_ANALOG ? "sensor" : "button";
    snprintf(ev, sizeof(ev), "%s:%s.%.*s", kind, NODE_NAME, PNAME_LEN, PORTS[port].name);
    fire(ev);
  }
  portsFailsafe();
  runTimers();
  uint32_t now = millis();
  if (now - tStream >= STREAM_MS) { tStream = now; streamStates(); }
  if (now - tFx >= FX_RESEND_MS) { tFx = now; resendFx(); }
  if (now - tNodes >= 1000) { tNodes = now; sendNodes(); }
  if (now - tLeds >= 20) { tLeds = now; renderLeds(); }
}
