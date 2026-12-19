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
| `firmware/waku_node/waku_page.h` | The controller page your phone opens (generated from `src/lib/play` by `scripts/build-controller.mts`; don't edit by hand). |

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

Or, from the Wishbrick site: open **Play** (or **Try the controls** on a design), tap
**Connect your set**, then **Open the controller**. That opens the same page on the set and puts
that kit's game on the Heart (kept in flash, listed as "Your kit" in the game menu).

The controller's **⋯** menu switches games, runs **Check every part** (each motor, servo, switch
and light moves once) and has **Update the Heart's firmware**: pick a `.bin` and the Heart flashes
itself and restarts. Each firmware change is compiled for every role by GitHub Actions
(`.github/workflows/firmware.yml`); the Heart's `.bin` is in that run's Artifacts.

## Two players

Every phone that opens the controller gets its own player number (shown top right; tap it to
swap). In Kickoff, player 1 drives the orange striker and player 2 the cyan rival.
**http://192.168.4.1/?p=2** still asks for player 2 directly.

## Testing the controller without boards

`npx -y -p esbuild -p tsx -p ws tsx scripts/mock-heart.mts` runs a pretend Heart on your computer
(same rules engine as the site's simulated set) and serves the page at http://localhost:8080.
`scripts/test-controller.mts` checks the whole phone-to-Heart conversation against it.

## Wiring notes (checked Dec 18)

- Use a **400-hole half breadboard** (it has the long + and − rails). The tiny
  170-hole ones have no rails.
- Beam **receivers** take power from the board's **3V3** pin, not 5V, so their
  signal wire can never put 5 V on a board pin. Senders, servos and LEDs use 5V.
- Push a **1000 µF capacitor** across the 5V and GND rails of each moving part
  (long leg to +). Three servos starting at once can dip the power and restart the board.
- Wheel speed, servo travel and LED brightness are set at the top of `waku_config.h`
  (`MOTOR_STOP_US`, `MOTOR_SPAN_US`, `SERVO_RANGE_DEG`, `WAKU_LED_BRIGHTNESS`).

## On the Wishbrick Core board

Our own board (`hardware/core-board`) runs the same firmware. Its plugs are labelled D0-D10 with the same
pins as the XIAO, so nothing in a plan or game changes.

- Arduino board: **ESP32S3 Dev Module**, USB CDC On Boot: **Enabled**, Flash Size: **8MB**,
  Partition Scheme: **8M with spiffs** (room for sounds). `waku_board.h` picks the Core board automatically
  for any board that isn't the XIAO (or set `#define WAKU_BOARD BOARD_CORE`).
- Plug servos, strips and modules straight into the D plugs: S (signal), + (5 V), - (GND).
- Sound plays through the board's own speaker plug (SPK), no MP3 module: track N is `/s/NNNN.wav` in the
  board's flash (16 kHz, 16-bit mono), or a short chime if the file isn't there.
- The LED next to the I2C plug: steady = powered, blinking = the Heart is talking to this part.
- Unplug to restart. Hold BOOT while plugging in only if an upload keeps failing.

## Make a new game

Copy a game in `waku_games.h`, change its controls and rules, add it to the
`GAMES` list, upload to the Heart. Events and actions are listed at the top of
that file.

## The Heart drives parts too

The Heart runs its own ports like any other board (speaker, lights, servos, sensors), so a small
living kit needs one board. Parts that drive about, or sit too far for a 30 cm extension, get their own.

## Make a new kind of part

Copy a preset in `waku_config.h`, give it a name and ports, upload. The Heart
discovers it automatically.

Compiled for every role with esp32 core 3.3.13, Adafruit NeoPixel 1.16, ArduinoJson,
WebSockets, Adafruit SSD1306 2.5 and GFX 2.0 (Dec 18). Not yet run on real hardware.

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

## One kit, one identity (waku_kit.h)

Every customer kit gets its own `waku_kit.h` at the production bench (made by `kitHeader()` in
src/lib/kit/identity.ts). It sets the Heart's Wi-Fi name and password (`WISH-xxxx`, printed on the pairing
card with a QR code), the kit's radio key `WAKU_MAGIC` (boards ignore packets from any other kit, so two
sets in one room never control each other), the order number and the firmware version. Put the same
`waku_kit.h` next to `waku_node.ino` for every board of that kit. Without it, the hand-built defaults apply
(`WAKU-HEART` / `wakeitup`, key 0x57AC). Both `waku_kit.h` and `waku_generated.h` are per kit and are not
committed.
