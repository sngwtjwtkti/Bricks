// ============================================================================
//  WAKU Engine v0 - port drivers (runs on every part except the Heart)
//
//  Turns numbers from the Heart into real movement and light, reads sensors,
//  and stops everything safely if the Heart goes quiet.
// ============================================================================
#pragma once
#include <Arduino.h>
#include <Adafruit_NeoPixel.h>
#include "waku_config.h"
#include "waku_protocol.h"

// Servo pulses: 50 Hz, 14-bit timer. 500..2500 microseconds covers the
// LEGO-compatible servos (Geekservo-style) used in the prototype.
static const int SERVO_HZ = 50, SERVO_BITS = 14;
static const uint32_t PERIOD_US = 20000;
static inline uint32_t usToDuty(int us) { return (uint32_t)us * ((1u << SERVO_BITS) - 1) / PERIOD_US; }

// Safety limits (the game can never go past these)
static const uint16_t FAILSAFE_MS    = 300;  // no word from the Heart -> stop motors, magnets off
static const uint16_t SWITCH_MAX_MS  = 4000; // a magnet / solenoid output never stays on longer
static const uint16_t DEBOUNCE_MS    = 25;

struct PortRT {
  int16_t  val = 0;          // last commanded value
  int16_t  in = 0;           // last reported input
  uint32_t inChangedAt = 0;
  uint32_t onSince = 0;      // for switch timeout
  Adafruit_NeoPixel* strip = nullptr;
  uint8_t  fx = FX_OFF; uint32_t color = 0; uint16_t fxMs = 0; uint32_t fxStart = 0;
};
static PortRT RT[MAX_PORTS];
static uint32_t lastStateAt = 0;

static void writeMotor(const PortDef& p, int v) {           // v -100..100
  v = constrain(v, -100, 100); if (p.invert) v = -v;
  ledcWrite(p.pin, usToDuty(1500 + v * 5));                 // 1000..2000 us, 1500 = stop
}
static void writeServo(const PortDef& p, int deg) {         // 0..180
  deg = constrain(deg, 0, 180);
  ledcWrite(p.pin, usToDuty(500 + deg * 2000 / 180));
}
static void writeSwitch(const PortDef& p, int on, PortRT& r) {
  if (on && !r.onSince) r.onSince = millis();
  if (!on) r.onSince = 0;
  if (on && millis() - r.onSince > SWITCH_MAX_MS) on = 0;   // protects coils and batteries
  digitalWrite(p.pin, (on ? HIGH : LOW) ^ (p.invert ? HIGH : LOW));
}

static void portsBegin() {
  for (uint8_t i = 0; i < NPORTS; i++) {
    const PortDef& p = PORTS[i];
    switch (p.type) {
      case P_MOTOR: ledcAttach(p.pin, SERVO_HZ, SERVO_BITS); writeMotor(p, 0); break;
      case P_SERVO: ledcAttach(p.pin, SERVO_HZ, SERVO_BITS); RT[i].val = 90; writeServo(p, 90); break;
      case P_SWITCH: pinMode(p.pin, OUTPUT); writeSwitch(p, 0, RT[i]); break;
      case P_LEDS:
        RT[i].strip = new Adafruit_NeoPixel(p.count, p.pin, NEO_GRB + NEO_KHZ800);
        RT[i].strip->begin(); RT[i].strip->setBrightness(90); RT[i].strip->clear(); RT[i].strip->show(); break;
      case P_BEAM: case P_BUTTON: pinMode(p.pin, INPUT_PULLUP); break;
      default: break;
    }
  }
}

// Apply a full state from the Heart
static void portsApply(const int16_t* vals, uint8_t n) {
  lastStateAt = millis();
  for (uint8_t i = 0; i < NPORTS && i < n; i++) {
    const PortDef& p = PORTS[i]; RT[i].val = vals[i];
    if (p.type == P_MOTOR) writeMotor(p, vals[i]);
    else if (p.type == P_SERVO) writeServo(p, vals[i]);
    else if (p.type == P_SWITCH) writeSwitch(p, vals[i], RT[i]);
  }
}

static void portsFx(uint8_t port, uint8_t fx, uint32_t color, uint16_t ms) {
  if (port >= NPORTS || PORTS[port].type != P_LEDS) return;
  RT[port].fx = fx; RT[port].color = color; RT[port].fxMs = ms; RT[port].fxStart = millis();
}

static uint32_t scaleColor(uint32_t c, float k) {
  uint8_t r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  return Adafruit_NeoPixel::Color(r * k, g * k, b * k);
}

static void renderLeds() {
  uint32_t now = millis();
  for (uint8_t i = 0; i < NPORTS; i++) {
    PortRT& r = RT[i]; if (!r.strip) continue;
    uint16_t n = r.strip->numPixels(); uint32_t t = now - r.fxStart;
    if (r.fxMs && t > r.fxMs && r.fx == FX_FLASH) r.fx = FX_SOLID;          // a flash settles to solid
    for (uint16_t k = 0; k < n; k++) {
      uint32_t c = 0;
      switch (r.fx) {
        case FX_SOLID:   c = scaleColor(r.color, 1); break;
        case FX_FLASH:   c = ((t / 120) % 2) ? scaleColor(r.color, 1) : 0; break;
        case FX_SWEEP:   c = (k < (uint32_t)n * t / max<uint16_t>(r.fxMs, 1)) ? scaleColor(r.color, 1) : 0; break;
        case FX_RAINBOW: c = r.strip->gamma32(r.strip->ColorHSV((k * 65536L / n + t * 20) & 0xFFFF)); break;
        case FX_BREATHE: c = scaleColor(r.color, 0.25f + 0.2f * sinf(t / 600.0f + k * 0.4f)); break;
        default: c = 0;
      }
      r.strip->setPixelColor(k, c);
    }
    r.strip->show();
  }
}

// Read inputs; returns port index whose value changed (or -1)
static int portsPollInputs(int16_t& outVal) {
  uint32_t now = millis();
  for (uint8_t i = 0; i < NPORTS; i++) {
    const PortDef& p = PORTS[i];
    if (p.type != P_BEAM && p.type != P_BUTTON) continue;
    int raw = digitalRead(p.pin);
    // Break-beam receivers pull LOW while they see the beam; HIGH = broken.
    // Buttons to ground pull LOW when pressed.
    int16_t v = (p.type == P_BEAM) ? (raw == HIGH) : (raw == LOW);
    if (p.invert) v = !v;
    if (v != RT[i].in && now - RT[i].inChangedAt > DEBOUNCE_MS) {
      RT[i].in = v; RT[i].inChangedAt = now; outVal = v; return i;
    }
  }
  return -1;
}

// If the Heart goes quiet: stop wheels, release magnets. Servos hold position.
static void portsFailsafe() {
  if (millis() - lastStateAt < FAILSAFE_MS) return;
  for (uint8_t i = 0; i < NPORTS; i++) {
    const PortDef& p = PORTS[i];
    if (p.type == P_MOTOR) { RT[i].val = 0; writeMotor(p, 0); }
    if (p.type == P_SWITCH) { RT[i].val = 0; writeSwitch(p, 0, RT[i]); }
  }
}
