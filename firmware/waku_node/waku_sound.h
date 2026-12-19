// ============================================================================
//  WAKU Engine - sound from the Core board's own speaker amplifier
//
//  A sound port on a Core board plays through the built-in amplifier instead of
//  an MP3 module. Track N plays /s/NNNN.wav from the board's flash (LittleFS,
//  written at the production bench: 16 kHz, 16-bit, mono, under 190 KB each).
//  If that file isn't there, a short two-note chime plays (its pitch follows the
//  track number), so a board straight from the factory still makes sound.
//  Playing happens on its own task, so motors and the radio never wait for it.
// ============================================================================
#pragma once
#include "waku_board.h"

#if WAKU_HAS_AMP
#include <ESP_I2S.h>
#include <LittleFS.h>

static I2SClass wakuI2S;
static QueueHandle_t soundQ = nullptr;
static bool soundFs = false;
static const uint32_t SOUND_RATE = 16000;

static void soundChime(uint16_t track) {
  int16_t buf[256];
  const float f1 = 440.0f * powf(2.0f, (track % 12) / 12.0f);
  for (int part = 0; part < 2; part++) {
    const float f = part ? f1 * 1.5f : f1;
    const int n = SOUND_RATE * 120 / 1000; float ph = 0;
    for (int i = 0; i < n; i += 256) {
      const int m = min(256, n - i);
      for (int k = 0; k < m; k++) {
        const float env = 1.0f - (float)(i + k) / n;
        buf[k] = (int16_t)(sinf(ph) * 6000.0f * env); ph += 2.0f * PI * f / SOUND_RATE;
      }
      wakuI2S.write((uint8_t*)buf, m * 2);
    }
  }
}

static void soundTask(void*) {
  uint16_t t;
  for (;;) {
    if (xQueueReceive(soundQ, &t, portMAX_DELAY) != pdTRUE) continue;
    digitalWrite(WAKU_AMP_EN, HIGH); delay(5);
    char path[24]; snprintf(path, sizeof(path), "/s/%04u.wav", t);
    bool played = false;
    if (soundFs && LittleFS.exists(path)) {
      File f = LittleFS.open(path, "r"); size_t len = f.size();
      if (len > 44 && len < 190000) {
        uint8_t* d = (uint8_t*)malloc(len);
        if (d) { f.read(d, len); wakuI2S.playWAV(d, len); free(d); played = true; }
      }
      f.close();
      wakuI2S.configureTX(SOUND_RATE, I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_MONO);  // back to the chime format
    }
    if (!played) soundChime(t);
    if (!uxQueueMessagesWaiting(soundQ)) digitalWrite(WAKU_AMP_EN, LOW);   // silent between sounds
  }
}

static void soundBegin() {
  if (soundQ) return;
  pinMode(WAKU_AMP_EN, OUTPUT); digitalWrite(WAKU_AMP_EN, LOW);
  wakuI2S.setPins(WAKU_I2S_BCLK, WAKU_I2S_LRCK, WAKU_I2S_DOUT);
  if (!wakuI2S.begin(I2S_MODE_STD, SOUND_RATE, I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_MONO)) { Serial.println("I2S failed"); return; }
  soundFs = LittleFS.begin(false);
  soundQ = xQueueCreate(4, sizeof(uint16_t));
  xTaskCreatePinnedToCore(soundTask, "waku_snd", 4096, nullptr, 1, nullptr, 0);
}

static void soundPlay(uint16_t track) { if (soundQ && track > 0) xQueueSend(soundQ, &track, 0); }
#endif
