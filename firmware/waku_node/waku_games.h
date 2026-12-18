// ============================================================================
//  WAKU Engine v0 - games
//
//  A game is a small JSON description. The engine is the same for every game:
//    controls : what your phone shows (joystick, buttons)
//    drive    : which joystick drives which wheels
//    loops    : parts that move on their own (keepers, a waving arm)
//    rules    : "when THIS happens, do THESE things"
//
//  Events:  wake | btn:<id> | beam:<node>.<port> | button:<node>.<port>
//           touch:<node>.<port> | sensor:<node>.<port>
//  Actions: ["set", "node.port", value]
//           ["toggle", "node.port", valueWhenOn]
//           ["pulse", "node.port", value, ms, valueAfter]
//           ["fx", "node.port", "solid|flash|sweep|rainbow|breathe|off", "#RRGGBB", ms]
//           ["score", "team", points]
//           ["sound", "wake|kick|goal|bells|hoho|drop|roar|spell|siren|launch|storm|cheer"]  (phone)
//           ["play", "node.port", track]          (the set's own speaker: 0001.wav = 1 ...)
//           ["text", "node.port", "GOAL!", size]  (a screen; screens named "score" show the score)
//           ["say", "text for the phone's log"]
//           ["after", ms, [ more actions ]]
//
//  This is the seed of the "describe any game" engine: later, the AI writes
//  these files. Today you can write and change them by hand.
// ============================================================================
#pragma once

static const char GAME_KICKOFF[] PROGMEM = R"JSON(
{
  "name": "Kickoff",
  "controls": [
    {"type": "joystick", "player": 0},
    {"type": "button", "id": "kick", "label": "Kick", "big": true},
    {"type": "button", "id": "magnet", "label": "Magnet", "toggle": true}
  ],
  "drive": [
    {"player": 0, "node": "striker", "left": "wheelL", "right": "wheelR", "speed": 90},
    {"player": 1, "node": "rival",   "left": "wheelL", "right": "wheelR", "speed": 90}
  ],
  "loops": [
    {"node": "stadium", "port": "keeperL", "min": 55, "max": 125, "period": 3200},
    {"node": "stadium", "port": "keeperR", "min": 55, "max": 125, "period": 2700}
  ],
  "rules": [
    {"on": "wake", "do": [
      ["fx", "stadium.lights", "sweep", "#2EE6FF", 1200],
      ["fx", "striker.eyes", "solid", "#2EE6FF", 0],
      ["fx", "rival.eyes", "solid", "#2EE6FF", 0],
      ["sound", "wake"], ["say", "The set is awake."],
      ["after", 1300, [["fx", "stadium.lights", "breathe", "#2EE6FF", 0]]]
    ]},
    {"on": "btn:kick", "do": [
      ["set", "striker.magnet", 0],
      ["pulse", "striker.leg", 165, 220, 25],
      ["sound", "kick"]
    ]},
    {"on": "btn:magnet", "do": [ ["toggle", "striker.magnet", 1] ]},
    {"on": "btn:kick2", "do": [
      ["set", "rival.magnet", 0],
      ["pulse", "rival.leg", 165, 220, 25],
      ["sound", "kick"]
    ]},
    {"on": "btn:magnet2", "do": [ ["toggle", "rival.magnet", 1] ]},
    {"on": "beam:stadium.goalR", "do": [
      ["score", "orange", 1], ["fx", "stadium.lights", "flash", "#FF5B22", 1800],
      ["sound", "goal"], ["say", "GOAL for orange!"],
      ["after", 1900, [["fx", "stadium.lights", "breathe", "#2EE6FF", 0]]]
    ]},
    {"on": "beam:stadium.goalL", "do": [
      ["score", "cyan", 1], ["fx", "stadium.lights", "flash", "#2EE6FF", 1800],
      ["sound", "goal"], ["say", "GOAL for cyan!"],
      ["after", 1900, [["fx", "stadium.lights", "breathe", "#2EE6FF", 0]]]
    ]}
  ]
}
)JSON";

static const char GAME_SANTA[] PROGMEM = R"JSON(
{
  "name": "Santa",
  "controls": [
    {"type": "button", "id": "fly", "label": "Fly", "toggle": true},
    {"type": "button", "id": "ho", "label": "Ho ho ho"},
    {"type": "button", "id": "drop", "label": "Drop a gift", "big": true},
    {"type": "button", "id": "sparkle", "label": "Tree sparkle"}
  ],
  "drive": [],
  "loops": [ {"node": "sleigh", "port": "arm", "min": 40, "max": 140, "period": 900} ],
  "rules": [
    {"on": "wake", "do": [
      ["fx", "tree.lights", "rainbow", "#000000", 0],
      ["fx", "sleigh.nose", "solid", "#FF1010", 0],
      ["fx", "house1.windows", "solid", "#1A0C06", 0],
      ["fx", "house2.windows", "solid", "#1A0C06", 0],
      ["sound", "wake"], ["say", "The village is awake."]
    ]},
    {"on": "btn:fly", "do": [ ["toggle", "sleigh.carriage", 55], ["sound", "bells"] ]},
    {"on": "btn:ho", "do": [
      ["fx", "sleigh.nose", "flash", "#FF1010", 1500], ["sound", "hoho"],
      ["after", 1600, [["fx", "sleigh.nose", "solid", "#FF1010", 0]]]
    ]},
    {"on": "btn:drop", "do": [ ["pulse", "sleigh.latch", 95, 500, 0], ["sound", "drop"] ]},
    {"on": "btn:sparkle", "do": [
      ["fx", "tree.lights", "flash", "#FFC933", 1200],
      ["after", 1300, [["fx", "tree.lights", "rainbow", "#000000", 0]]]
    ]},
    {"on": "beam:house1.chimney", "do": [
      ["fx", "house1.windows", "solid", "#FFB347", 0], ["sound", "bells"], ["say", "A gift landed in house 1!"]
    ]},
    {"on": "beam:house2.chimney", "do": [
      ["fx", "house2.windows", "solid", "#FFB347", 0], ["sound", "bells"], ["say", "A gift landed in house 2!"]
    ]}
  ]
}
)JSON";

struct GameEntry { const char* id; const char* label; const char* json; };
static const GameEntry GAMES[] = {
#ifdef HAS_GENERATED_GAME
  {"generated", "This set (Bring to life)", GAME_GENERATED},
#endif
  {"kickoff", "Kickoff soccer", GAME_KICKOFF},
  {"santa",   "Santa's village", GAME_SANTA},
};
static const uint8_t NGAMES = sizeof(GAMES) / sizeof(GAMES[0]);
