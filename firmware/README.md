# WAKU Engine v0

The first real, working version of the WAKU engine: real LEGO-compatible bricks,
real motors and lights, your phone as the controller. No soldering.

One firmware runs on every part. Each part tells the Heart what it has
("ports"). The Heart runs whatever game you load, written as a small JSON file.

## What's in here

| File | What it does |
| --- | --- |
| `firmware/waku_node/waku_node.ino` | The program. Upload it to every board. |
| `firmware/waku_node/waku_config.h` | Pick which part a board is (`WAKU_ROLE`) and its pins. |
| `firmware/waku_node/waku_heart.h` | The Heart: Wi-Fi for your phone, the game engine, the radio. |
| `firmware/waku_node/waku_ports.h` | Motors, servos, lights, sensors, and the safety stop. |
| `firmware/waku_node/waku_protocol.h` | The radio messages between parts (ESP-NOW). |
| `firmware/waku_node/waku_games.h` | The games: Kickoff soccer and Santa's village. |
| `firmware/waku_node/waku_page.h` | The controller page your phone opens. |

## Upload in 6 steps

1. Install the Arduino IDE (arduino.cc).
2. Settings → Additional boards manager URLs → add
   `https://espressif.github.io/arduino-esp32/package_esp32_index.json`
3. Boards Manager → install **esp32** by Espressif (3.x or newer).
4. Library Manager → install **Adafruit NeoPixel**, **ArduinoJson**, **WebSockets** (by Markus Sattler).
5. Open `firmware/waku_node/waku_node.ino`. In `waku_config.h` set `WAKU_ROLE`
   (for example `ROLE_HEART`). Board: **XIAO_ESP32S3**. Plug the board in by USB-C and press Upload.
6. Repeat for each part with its own role.

## Play

1. Power every part.
2. On your phone, join Wi-Fi **WAKU-HEART** (password `wakeitup`).
3. Open **http://192.168.4.1**. Tap **Wake it up**.

## Make a new game

Copy a game in `waku_games.h`, change its controls and rules, add it to the
`GAMES` list, upload to the Heart. Events and actions are listed at the top of
that file.

## Make a new kind of part

Copy a preset in `waku_config.h`, give it a name and ports, upload. The Heart
discovers it automatically.

Compiled and checked for every role against the esp32 board package and the
three libraries above. Not yet run on real hardware.

## A set planned by "Bring to life"

Every design on the site has a **Bring to life** tab. It plans the boards, motors, lights and
sensors for that exact model, and writes the game. Download **waku_generated.h** from that tab:

1. Put `waku_generated.h` in `firmware/waku_node/`.
2. In `waku_config.h`, set `#define WAKU_ROLE ROLE_GENERATED`.
3. Set `#define WAKU_NODE 0` for the Heart, `1` for the first part, `2` for the next, in the order
   the tab lists them. Upload to each board with its own number.
4. On the phone, choose **This set (Bring to life)** from the game menu.

## Every kind of part the engine drives

| Port kind | Parts (see `src/lib/life/catalog.ts`) | What the game JSON does with it |
|---|---|---|
| motor | continuous servo, gear motor | `drive`, `set` speed -100..100 |
| servo | positional servo, linear servo | `set` / `pulse` angle 0..180 |
| switch | electromagnet, solenoid, mist module, vibration motor | `set` / `pulse` on/off (safety cut-off after 4 s on) |
| leds | LED strip, ring, 8x8 matrix | `fx` solid, flash, sweep, rainbow, breathe |
| light | single dimmable LED, mini fan | `set` 0..100 % |
| sound | MP3 player module + speaker (DFPlayer Mini, TX on the port pin) | `play` track number; files 0001.mp3, 0002.mp3 ... on the microSD |
| display | 0.96" OLED, I2C on D4/D5 | `text`; a screen named `score` shows the score by itself |
| beam | IR break-beam | event `beam:node.port` |
| button | button, tilt switch, magnet (Hall) switch | event `button:node.port` |
| touch | copper tape or any metal part on D0-D3 or D8-D10 | event `touch:node.port` |
| analog | light sensor | event `sensor:node.port` above `count` % |

Extra libraries for screens: Adafruit SSD1306 and Adafruit GFX.
