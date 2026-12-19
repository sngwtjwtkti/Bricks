// ============================================================================
//  WAKU Engine v0 - node configuration
//  ONE firmware runs on EVERY board. Pick what this board is, then upload.
//
//  1. Change WAKU_ROLE below to the part you are flashing.
//  2. Upload. Repeat for the next board.
//
//  Every board tells the Heart what it has ("ports") when it powers on.
//  The Heart then runs whatever game you choose with those ports.
//  To make a NEW kind of part, copy a preset and change its ports. That's all.
// ============================================================================
#pragma once
#include <Arduino.h>
#include "waku_board.h"   // XIAO or the Wishbrick Core board (same pin names)

// ---- this kit's identity (written per order at the production bench) ----
// waku_kit.h sets the kit's Wi-Fi name and password, its radio key (so two kits in one room never
// control each other), the order number and the firmware version. Without it the defaults below apply.
#if __has_include("waku_kit.h")
  #include "waku_kit.h"
#endif
#ifndef WAKU_KIT_ORDER
#define WAKU_KIT_ORDER "DEV"
#endif
#ifndef WAKU_FW
#define WAKU_FW "dev"
#endif

// ---- choose ONE ----
#define ROLE_HEART    1   // the console: Wi-Fi for your phone, runs the game
#define ROLE_STRIKER  2   // orange player: 2 wheels, kicking leg, optional magnet
#define ROLE_RIVAL    3   // cyan player: same parts, different name
#define ROLE_STADIUM  4   // lights, 2 goal sensors, 2 goalkeepers
#define ROLE_SLEIGH   5   // Santa: rail motor, waving arm, gift latch, red nose
#define ROLE_HOUSE1   6   // a house: window lights + chimney sensor
#define ROLE_HOUSE2   7   // a second house
#define ROLE_TREE     8   // Christmas tree lights
#define ROLE_GENERATED 99 // a set planned by "Bring to life": uses waku_generated.h + WAKU_NODE

#ifndef WAKU_ROLE
#define WAKU_ROLE ROLE_STRIKER
#endif

// Only for ROLE_GENERATED: which part of the planned set this board is (0 = the Heart)
#ifndef WAKU_NODE
#define WAKU_NODE 0
#endif

// ---- radio / Wi-Fi (all boards must use the same channel) ----
#define WAKU_CHANNEL   1
#ifndef WAKU_AP_NAME
#define WAKU_AP_NAME   "WAKU-HEART"
#endif
#ifndef WAKU_AP_PASS
#define WAKU_AP_PASS   "wakeitup"        // 8+ characters. Change it for your set.
#endif

// ---- motor, servo and light tuning (matches the Kickoff parts list) ----
// Wheels: Geekservo-style continuous servos stop at 1500 us and reach full
// speed at 500 / 2500 us (KittenBot spec). If a wheel creeps when it should
// stop, nudge MOTOR_STOP_US by 10 at a time (for example 1490 or 1510).
#define MOTOR_STOP_US    1500
#define MOTOR_SPAN_US    1000   // full speed = stop +/- this many microseconds
// Legs and keepers: the Kickoff parts list uses 180-degree Geekservos.
// If yours is the grey 270-degree Geekservo, change this to 270. Games always
// use real degrees 0..180 with 90 = the middle of the servo's travel.
#define SERVO_RANGE_DEG  180
// LED strips: 0..255. Lower it if lights flicker or a board restarts.
#define WAKU_LED_BRIGHTNESS 90

// ---- port types ----
enum PortType : uint8_t {
  P_NONE   = 0,
  P_MOTOR  = 1,  // continuous-rotation servo (wheels, rail carriage). value -100..100
  P_SERVO  = 2,  // positional servo (leg, arm, keeper, latch). value 0..180 degrees
  P_SWITCH = 3,  // on/off output through a driver module (magnet, solenoid). 0/1
  P_LEDS   = 4,  // addressable LED strip. effects sent by the Heart
  P_BEAM   = 5,  // infrared break-beam receiver. reports 1 = beam broken
  P_BUTTON = 6,  // push button, tilt switch, magnet (Hall) switch. reports 1 = pressed
  P_LIGHT  = 7,  // dimmable single LED or a small fan. value 0..100 %
  P_TOUCH  = 8,  // touch pad (copper tape, a metal part). reports 1 = touched
  P_ANALOG = 9,  // analog sensor (light sensor...). reports 1 above `count` % of full scale
  P_DISPLAY = 10, // 0.96" I2C OLED on D4 (SDA) / D5 (SCL). `count` = I2C address (60 = 0x3C)
  P_SOUND  = 11, // MP3 player module (DFPlayer Mini) RX on this pin. value = track number to play
};

struct PortDef {
  const char* name;   // max 9 characters
  PortType    type;
  int         pin;
  int         count;  // LEDs on a strip; ignored otherwise
  bool        invert; // motors mounted mirror-image; outputs that are active-low
};

// Pin names D0..D10 are the labels printed on the Seeed XIAO ESP32S3 board and next to the
// nine plugs of the Wishbrick Core board (same GPIOs, see waku_board.h).
#if WAKU_ROLE == ROLE_GENERATED
  #include "waku_generated.h"   // download it from the design's Bring to life tab
#elif WAKU_ROLE == ROLE_HEART
  #define NODE_NAME "heart"
  static const PortDef PORTS[] = { {"status", P_LEDS, D0, 8, false} };
#elif WAKU_ROLE == ROLE_STRIKER || WAKU_ROLE == ROLE_RIVAL
  // Wiring: D0 left wheel, D1 right wheel, D2 leg servo, D3 magnet driver IN,
  // D4 eye LEDs DIN. Servos and LEDs take power from the 5V rail.
  #if WAKU_ROLE == ROLE_STRIKER
    #define NODE_NAME "striker"
  #else
    #define NODE_NAME "rival"
  #endif
  static const PortDef PORTS[] = {
    {"wheelL", P_MOTOR,  D0, 0, false},
    {"wheelR", P_MOTOR,  D1, 0, true },   // right wheel faces the other way
    {"leg",    P_SERVO,  D2, 0, false},
    {"magnet", P_SWITCH, D3, 0, false},   // optional: leave unplugged if not fitted
    {"eyes",   P_LEDS,   D4, 2, false},   // optional: 2 LEDs as glowing eyes
  };
#elif WAKU_ROLE == ROLE_STADIUM
  // Wiring: D0 LED strip DIN, D1 left goal receiver, D2 right goal receiver,
  // D3 left keeper servo, D4 right keeper servo. Beam RECEIVERS take power
  // from the 3V3 pin (so their signal can never reach 5 V); beam SENDERS,
  // servos and the strip take the 5V rail.
  #define NODE_NAME "stadium"
  static const PortDef PORTS[] = {
    {"lights",  P_LEDS,  D0, 30, false},
    {"goalL",   P_BEAM,  D1, 0,  false},
    {"goalR",   P_BEAM,  D2, 0,  false},
    {"keeperL", P_SERVO, D3, 0,  false},
    {"keeperR", P_SERVO, D4, 0,  false},
  };
#elif WAKU_ROLE == ROLE_SLEIGH
  #define NODE_NAME "sleigh"
  static const PortDef PORTS[] = {
    {"carriage", P_MOTOR, D0, 0, false},
    {"arm",      P_SERVO, D1, 0, false},
    {"latch",    P_SERVO, D2, 0, false},
    {"nose",     P_LEDS,  D3, 1, false},
  };
#elif WAKU_ROLE == ROLE_HOUSE1 || WAKU_ROLE == ROLE_HOUSE2
  #if WAKU_ROLE == ROLE_HOUSE1
    #define NODE_NAME "house1"
  #else
    #define NODE_NAME "house2"
  #endif
  static const PortDef PORTS[] = {
    {"windows", P_LEDS, D0, 6, false},
    {"chimney", P_BEAM, D1, 0, false},
  };
#elif WAKU_ROLE == ROLE_TREE
  #define NODE_NAME "tree"
  static const PortDef PORTS[] = { {"lights", P_LEDS, D0, 20, false} };
#else
  #error "Unknown WAKU_ROLE"
#endif

static const uint8_t NPORTS = sizeof(PORTS) / sizeof(PORTS[0]);

// Is this board the Heart?
#if WAKU_ROLE == ROLE_HEART || (WAKU_ROLE == ROLE_GENERATED && WAKU_NODE == 0)
  #define WAKU_IS_HEART 1
#else
  #define WAKU_IS_HEART 0
#endif
