// ============================================================================
//  WAKU Engine v0 - port drivers (runs on every part, the Heart included)
//
//  Turns numbers from the Heart into real movement and light, reads sensors,
//  and stops everything safely if the Heart goes quiet.
// ============================================================================
#pragma once
#include <Arduino.h>
#include <Adafruit_NeoPixel.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include "waku_config.h"
#include "waku_protocol.h"
#include "waku_board.h"
#include "waku_sound.h"

// Servo pulses: 50 Hz, 14-bit timer. 500..2500 microseconds covers the
// LEGO-compatible servos (Geekservo-style) used in the prototype.
static const int SERVO_HZ = 50, SERVO_BITS = 14;
static const uint32_t PERIOD_US = 20000;
static inline uint32_t usToDuty(int us) { return (uint32_t)us * ((1u << SERVO_BITS) - 1) / PERIOD_US; }

// Safety limits (the game can never go past these)
static const uint16_t FAILSAFE_MS    = 300;  // no word from the Heart -> stop motors, magnets off
static const uint16_t SWITCH_MAX_MS  = 4000; // a magnet / solenoid output never stays on longer
static const uint16_t DEBOUNCE_MS    = 25;

static Adafruit_SSD1306* screen = nullptr;     // one screen per board (I2C on D4/D5)
static HardwareSerial& mp3 = Serial1;           // one MP3 player per board

// DFPlayer Mini command: 7E FF 06 CMD 00 HI LO CHK_HI CHK_LO EF
static void mp3Cmd(uint8_t cmd, uint16_t arg) {
  uint8_t b[10] = {0x7E, 0xFF, 0x06, cmd, 0x00, (uint8_t)(arg >> 8), (uint8_t)arg, 0, 0, 0xEF};
  uint16_t sum = 0; for (int i = 1; i < 7; i++) sum += b[i]; sum = -sum;
  b[7] = sum >> 8; b[8] = sum & 0xFF; mp3.write(b, 10);
}

struct PortRT {
  int16_t  val = 0;          // last commanded value
  int16_t  in = 0;           // last reported input
  uint32_t inChangedAt = 0;
  uint32_t onSince = 0;      // for switch timeout
  Adafruit_NeoPixel* strip = nullptr;
  uint8_t  fx = FX_OFF; uint32_t color = 0; uint16_t fxMs = 0; uint32_t fxStart = 0;
  uint16_t base = 0;         // touch / analog baseline
  uint32_t stopSince = 0;    // motor: when it was last told to stop
};
static PortRT RT[MAX_PORTS];
static int16_t prevSound[MAX_PORTS] = {0};
static uint32_t lastStateAt = 0;

static const uint16_t MOTOR_IDLE_MS = 300;  // after this long at "stop", send no pulses at all

static void writeMotor(const PortDef& p, int v, PortRT& r) { // v -100..100
  v = constrain(v, -100, 100); if (p.invert) v = -v;
  if (v != 0) { r.stopSince = 0; ledcWrite(p.pin, usToDuty(MOTOR_STOP_US + v * MOTOR_SPAN_US / 100)); return; }
  // Stop: send the stop pulse for a moment, then no pulses. A continuous servo
  // with no pulses stands still, so a wheel whose stop point is slightly off
  // can't creep.
  if (!r.stopSince) r.stopSince = millis() | 1;
  ledcWrite(p.pin, millis() - r.stopSince < MOTOR_IDLE_MS ? usToDuty(MOTOR_STOP_US) : 0);
}
// Games use real degrees with 90 = the middle of the servo's travel, so a
// game works the same on a 180-degree or a 270-degree servo.
static void writeServo(const PortDef& p, int deg) {         // 0..180, 90 = middle
  deg = constrain(deg, 0, 180);
  ledcWrite(p.pin, usToDuty(1500 + (deg - 90) * 2000 / SERVO_RANGE_DEG));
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
      case P_MOTOR: ledcAttach(p.pin, SERVO_HZ, SERVO_BITS); writeMotor(p, 0, RT[i]); break;
      case P_SERVO: ledcAttach(p.pin, SERVO_HZ, SERVO_BITS); RT[i].val = 90; writeServo(p, 90); break;
      case P_SWITCH: pinMode(p.pin, OUTPUT); writeSwitch(p, 0, RT[i]); break;
      case P_LEDS:
        RT[i].strip = new Adafruit_NeoPixel(p.count, p.pin, NEO_GRB + NEO_KHZ800);
        RT[i].strip->begin(); RT[i].strip->setBrightness(WAKU_LED_BRIGHTNESS); RT[i].strip->clear(); RT[i].strip->show(); break;
      case P_BEAM: case P_BUTTON: pinMode(p.pin, INPUT_PULLUP); break;
      case P_LIGHT: ledcAttach(p.pin, 5000, 10); ledcWrite(p.pin, 0); break;
      case P_TOUCH: { uint32_t sum = 0; for (int k = 0; k < 8; k++) { sum += touchRead(p.pin); delay(5); } RT[i].base = sum / 8; } break;
      case P_ANALOG: pinMode(p.pin, INPUT); break;
      case P_DISPLAY:
        Wire.begin();   // XIAO ESP32S3: SDA = D4, SCL = D5
        screen = new Adafruit_SSD1306(128, 64, &Wire, -1);
        if (!screen->begin(SSD1306_SWITCHCAPVCC, p.count ? p.count : 0x3C)) { delete screen; screen = nullptr; break; }
        screen->clearDisplay(); screen->setTextColor(SSD1306_WHITE); screen->setTextSize(2);
        screen->setCursor(0, 24); screen->print(NODE_NAME); screen->display(); break;
      case P_SOUND:
#if WAKU_HAS_AMP
        soundBegin();       // Core board: built-in amplifier, the plug pin stays free
#else
        mp3.begin(9600, SERIAL_8N1, -1, p.pin); delay(400);
        mp3Cmd(0x06, 24);   // volume 0..30
#endif
        break;
      default: break;
    }
  }
}

// Apply a full state from the Heart
static void portsApply(const int16_t* vals, uint8_t n) {
  lastStateAt = millis();
  for (uint8_t i = 0; i < NPORTS && i < n; i++) {
    const PortDef& p = PORTS[i]; RT[i].val = vals[i];
    if (p.type == P_MOTOR) writeMotor(p, vals[i], RT[i]);
    else if (p.type == P_SERVO) writeServo(p, vals[i]);
    else if (p.type == P_SWITCH) writeSwitch(p, vals[i], RT[i]);
    else if (p.type == P_LIGHT) ledcWrite(p.pin, constrain(vals[i], 0, 100) * 1023 / 100);
    else if (p.type == P_SOUND && vals[i] != prevSound[i]) {
#if WAKU_HAS_AMP
      soundPlay(vals[i]);
#else
      if (vals[i] > 0) mp3Cmd(0x03, vals[i]);
#endif
      prevSound[i] = vals[i];
    }
  }
}

// Show text on the board's screen
static void portsText(uint8_t port, uint8_t size, const char* text) {
  if (!screen || port >= NPORTS || PORTS[port].type != P_DISPLAY) return;
  screen->clearDisplay(); screen->setTextSize(constrain(size, 1, 4));
  int16_t x, y; uint16_t w, h; screen->getTextBounds(text, 0, 0, &x, &y, &w, &h);
  screen->setCursor(max(0, (128 - (int)w) / 2), max(0, (64 - (int)h) / 2));
  screen->print(text); screen->display();
}

static void portsFx(uint8_t port, uint8_t fx, uint32_t color, uint16_t ms) {
  if (port >= NPORTS || PORTS[port].type != P_LEDS) return;
  // the Heart resends lasting effects now and then: keep the animation running smoothly
  if (ms == 0 && RT[port].fx == fx && RT[port].color == color && RT[port].fxMs == 0) return;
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
    int16_t v;
    if (p.type == P_BEAM || p.type == P_BUTTON) {
      int raw = digitalRead(p.pin);
      // Break-beam receivers pull LOW while they see the beam; HIGH = broken.
      // Buttons to ground pull LOW when pressed.
      v = (p.type == P_BEAM) ? (raw == HIGH) : (raw == LOW);
    } else if (p.type == P_TOUCH) {
      v = touchRead(p.pin) > RT[i].base * 1.15f;   // ESP32-S3 touch reading rises when touched
    } else if (p.type == P_ANALOG) {
      int pct = analogRead(p.pin) * 100 / 4095, th = p.count ? p.count : 50;
      v = RT[i].in ? pct > th - 5 : pct > th + 5;    // a little hysteresis
    } else continue;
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
    if (p.type == P_MOTOR) { RT[i].val = 0; writeMotor(p, 0, RT[i]); }
    if (p.type == P_SWITCH) { RT[i].val = 0; writeSwitch(p, 0, RT[i]); }
    if (p.type == P_LIGHT) { RT[i].val = 0; ledcWrite(p.pin, 0); }
  }
}
