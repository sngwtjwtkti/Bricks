// ============================================================================
//  WAKU Engine v0
//  One firmware for every part. Set WAKU_ROLE in waku_config.h, then upload.
//
//  Board:     Seeed Studio XIAO ESP32S3, or the Wishbrick Core board ("ESP32S3 Dev Module",
//             USB CDC On Boot: Enabled). See waku_board.h.
//  Arduino:   esp32 board package 3.x or newer
//  Libraries: Adafruit NeoPixel, Adafruit SSD1306 (+ Adafruit GFX), ArduinoJson (7.x),
//             WebSockets (Markus Sattler)
// ============================================================================
#include "waku_config.h"
#include "waku_protocol.h"

#if WAKU_IS_HEART
// ------------------------------------------------------------------ the Heart
// The Heart drives its own ports too (speaker, lights, servos...), so a small set needs one board.
#include "waku_ports.h"
#include "waku_heart.h"
void setup() { Serial.begin(115200); delay(300); boardBegin(); portsBegin(); heartSetup(); }
void loop()  { heartLoop(); boardTick(); }

#else
// ------------------------------------------------------------------ every other part
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include "waku_ports.h"

static const uint8_t BCAST[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
struct Pkt { uint8_t len; int8_t rssi; uint8_t data[250]; };
static QueueHandle_t rxq;
static uint32_t seq = 0; static int8_t lastRssi = 0;

static void onRecv(const esp_now_recv_info_t* info, const uint8_t* data, int len) {
  if (len < (int)sizeof(Hdr) || len > 250) return;
  Pkt p; p.len = len; p.rssi = info && info->rx_ctrl ? info->rx_ctrl->rssi : 0; memcpy(p.data, data, len);
  xQueueSend(rxq, &p, 0);
}

static void sendHello() {
  MsgHello m; memset(&m, 0, sizeof(m)); fillHdr(m.h, MSG_HELLO, NODE_NAME, ++seq);
  m.nports = NPORTS; m.rssi = lastRssi; m.uptimeS = millis() / 1000;
  for (uint8_t i = 0; i < NPORTS; i++) {
    strncpy(m.ports[i].name, PORTS[i].name, PNAME_LEN - 1); m.ports[i].type = PORTS[i].type; m.ports[i].count = PORTS[i].count;
  }
  esp_now_send(BCAST, (uint8_t*)&m, sizeof(Hdr) + 4 + sizeof(PortInfo) * NPORTS);
}

static void sendEvent(uint8_t port, int16_t val) {
  MsgEvent m; fillHdr(m.h, MSG_EVENT, NODE_NAME, ++seq); m.port = port; m.val = val;
  for (int i = 0; i < 3; i++) { esp_now_send(BCAST, (uint8_t*)&m, sizeof(m)); delay(2); }  // 3 copies, Heart ignores repeats
}

static bool forMe(const Hdr* h) { return !strncmp(h->node, NODE_NAME, NAME_LEN); }

void setup() {
  Serial.begin(115200); delay(300);
  boardBegin();
  portsBegin();
  rxq = xQueueCreate(16, sizeof(Pkt));
  WiFi.mode(WIFI_STA); WiFi.disconnect();
  esp_wifi_set_ps(WIFI_PS_NONE);
  esp_wifi_set_channel(WAKU_CHANNEL, WIFI_SECOND_CHAN_NONE);
  if (esp_now_init() != ESP_OK) { Serial.println("ESP-NOW failed"); return; }
  esp_now_peer_info_t peer = {}; memcpy(peer.peer_addr, BCAST, 6);
  peer.channel = WAKU_CHANNEL; peer.ifidx = WIFI_IF_STA; peer.encrypt = false; esp_now_add_peer(&peer);
  esp_now_register_recv_cb(onRecv);
  Serial.printf("WAKU part '%s' ready with %d ports\n", NODE_NAME, NPORTS);
}

void loop() {
  static uint32_t tHello = 0, tLeds = 0;
  Pkt p;
  while (xQueueReceive(rxq, &p, 0) == pdTRUE) {
    const Hdr* h = (const Hdr*)p.data;
    if (h->magic != WAKU_MAGIC || h->ver != WAKU_VER || !forMe(h)) continue;
    lastRssi = p.rssi; boardBlink();
    if (h->type == MSG_STATE) { const MsgState* m = (const MsgState*)p.data; portsApply(m->val, m->n); }
    else if (h->type == MSG_FX) { const MsgFx* m = (const MsgFx*)p.data; portsFx(m->port, m->fx, m->color, m->ms); }
    else if (h->type == MSG_TEXT) { const MsgText* m = (const MsgText*)p.data; char t[49]; memcpy(t, m->text, 48); t[48] = 0; portsText(m->port, m->size, t); }
  }
  boardTick();
  int16_t v; int port = portsPollInputs(v);
  if (port >= 0) sendEvent(port, v);
  portsFailsafe();
  uint32_t now = millis();
  if (now - tHello >= 1000) { tHello = now; sendHello(); }
  if (now - tLeds >= 20) { tLeds = now; renderLeds(); }
}
#endif
