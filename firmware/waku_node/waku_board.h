// ============================================================================
//  WAKU Engine - which circuit board this firmware runs on
//
//  BOARD_XIAO_S3  Seeed XIAO ESP32S3 on a breadboard (the v0 prototype).
//  BOARD_CORE     Wishbrick Core rev A, our own board (hardware/core-board).
//                 Arduino board: "ESP32S3 Dev Module", USB CDC On Boot: Enabled.
//
//  The Core board uses the SAME GPIO behind every pin name as the XIAO
//  (D0 = GPIO1 ... D10 = GPIO9), so every plan, game and wiring note works on
//  both. The Core board adds a built-in speaker amplifier and a status light.
// ============================================================================
#pragma once
#include <Arduino.h>

#define BOARD_XIAO_S3 1
#define BOARD_CORE    2

#ifndef WAKU_BOARD
  #if defined(ARDUINO_XIAO_ESP32S3)
    #define WAKU_BOARD BOARD_XIAO_S3
  #else
    #define WAKU_BOARD BOARD_CORE
  #endif
#endif

#if WAKU_BOARD == BOARD_CORE
  // Pin names printed next to the nine plugs (same GPIOs as the XIAO ESP32S3).
  // The generic ESP32-S3 core already names some of these; the values agree.
  #ifndef D0
    #define D0 1
    #define D1 2
    #define D2 3
    #define D3 4
    #define D4 5
    #define D5 6
    #define D8 7
    #define D9 8
    #define D10 9
  #endif
  #define WAKU_HAS_AMP   1    // NS4168 amplifier + speaker plug "SPK"
  #define WAKU_I2S_BCLK  10
  #define WAKU_I2S_LRCK  11
  #define WAKU_I2S_DOUT  12
  #define WAKU_AMP_EN    13   // high = amplifier on (right channel), low = off and silent
  #define WAKU_STATUS_LED 21  // the "LED" light next to the I2C plug, on = high
#else
  #define WAKU_HAS_AMP   0
  #define WAKU_STATUS_LED -1
#endif

static inline void boardBegin() {
#if WAKU_STATUS_LED >= 0
  pinMode(WAKU_STATUS_LED, OUTPUT); digitalWrite(WAKU_STATUS_LED, HIGH);   // on = powered and running
#endif
}

// Status light: steady on = powered, waiting for the Heart; blinking = the Heart is talking to this part.
static uint32_t boardHeardAt = 0;
static inline void boardBlink() { boardHeardAt = millis() | 1; }   // call when a message from the Heart arrives
static inline void boardTick() {
#if WAKU_STATUS_LED >= 0
  uint32_t now = millis();
  bool talking = boardHeardAt && now - boardHeardAt < 500;
  digitalWrite(WAKU_STATUS_LED, talking ? ((now / 150) & 1) : HIGH);
#endif
}
