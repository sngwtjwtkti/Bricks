// ============================================================================
//  WAKU Engine v0 - radio protocol (ESP-NOW broadcast, channel WAKU_CHANNEL)
//
//  Every message is broadcast. Each board keeps the messages addressed to it.
//  The Heart streams the full state of every output 50 times a second, so a
//  lost packet is simply replaced by the next one 20 ms later.
// ============================================================================
#pragma once
#include <Arduino.h>

// Radio key: every board of one kit shares it and ignores packets with any other key, so two kits in
// the same room stay apart. waku_kit.h sets it per order; 0x57AC is the hand-built (dev) key.
#ifndef WAKU_MAGIC
#define WAKU_MAGIC 0x57AC
#endif
#define WAKU_VER   1
#define NAME_LEN   12
#define PNAME_LEN  10
#define MAX_PORTS  10

enum MsgType : uint8_t {
  MSG_HELLO = 1,  // node -> heart, every second: "I'm here, these are my ports"
  MSG_STATE = 2,  // heart -> node, 50x/second: values for every output port
  MSG_EVENT = 3,  // node -> heart: an input changed (beam broken, button pressed)
  MSG_FX    = 4,  // heart -> node: light effect on an LED port
  MSG_TEXT  = 5,  // heart -> node: text for a screen
};

struct __attribute__((packed)) Hdr {
  uint16_t magic;
  uint8_t  type;
  uint8_t  ver;
  char     node[NAME_LEN];   // sender for HELLO/EVENT, target for STATE/FX
  uint32_t seq;
};

struct __attribute__((packed)) PortInfo { char name[PNAME_LEN]; uint8_t type; uint8_t count; };

struct __attribute__((packed)) MsgHello {
  Hdr h; uint8_t nports; int8_t rssi; uint16_t uptimeS; PortInfo ports[MAX_PORTS];
};

struct __attribute__((packed)) MsgState {
  Hdr h; uint8_t n; int16_t val[MAX_PORTS];   // index = port index on that node
};

struct __attribute__((packed)) MsgEvent {
  Hdr h; uint8_t port; int16_t val;
};

enum FxType : uint8_t { FX_OFF = 0, FX_SOLID = 1, FX_FLASH = 2, FX_SWEEP = 3, FX_RAINBOW = 4, FX_BREATHE = 5 };

struct __attribute__((packed)) MsgFx {
  Hdr h; uint8_t port; uint8_t fx; uint32_t color; uint16_t ms;
};

struct __attribute__((packed)) MsgText {
  Hdr h; uint8_t port; uint8_t size; char text[48];
};

static inline void fillHdr(Hdr& h, MsgType t, const char* node, uint32_t seq) {
  h.magic = WAKU_MAGIC; h.type = t; h.ver = WAKU_VER; h.seq = seq;
  memset(h.node, 0, NAME_LEN); strncpy(h.node, node, NAME_LEN - 1);
}
