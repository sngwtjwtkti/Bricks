# Wishbrick Core board, rev A

Our own small electronics board for living kits. One board runs any part of a kit (the Heart or any moving
or lighting part), plugs straight onto Technic pins, and replaces the XIAO + breadboard + jumper wires of the
v0 prototype. Factory-ready files for JLCPCB are in `fab/`. **Nothing has been ordered.** Ordering a first
batch waits for Dave's yes.

![top](fab/wishbrick-core-top.png)

## What it has to do (requirements, from the WAKU firmware and the electronics library)

| Need | Where it comes from | Rev A answer |
| --- | --- | --- |
| Same pin names as today: D0-D5, D8-D10 (9 pins), D4/D5 = screen | `src/lib/life/plan.ts` PINS, `waku_ports.h` | 9 plugs labelled D0-D10, **same GPIO behind each name as the XIAO ESP32S3**, so every plan and game works unchanged |
| Every port kind on any pin: motor, servo, switch module, LED strip, beam, button, light, touch, analog, screen, sound | `waku_config.h` PortType | Each plug is SIG / 5V / GND in servo-plug order, signal through 220 ohm. Servos, strips, driver modules and sensor modules plug in directly |
| Up to 6 servos at once, LED strips up to 30 LEDs | catalog mA, contract limits | 5 V rail straight from USB-C behind a 2 A resettable fuse, 2 x 100 uF reserve so servos starting together can't restart the board |
| Screen (0.96" OLED, I2C) | catalog `oled` | 4-pin JST-SH plug in Qwiic/STEMMA QT order on D4/D5 (the planner already puts the screen there) |
| Sound | catalog `speaker` (MP3 module + microSD, $6) | Built-in 2.5 W amplifier (NS4168) + 2-pin speaker plug. Sounds come from the board's own flash: **no MP3 module, no microSD** |
| Radio (ESP-NOW between parts, Wi-Fi to the phone) | `waku_protocol.h`, `waku_heart.h` | ESP32-S3-WROOM-1-N8 module (FCC/CE pre-certified radio), antenna at the board edge with a copper keep-out |
| Load code without a USB-serial chip | firmware upload, production flash station | Native USB on the ESP32-S3 (USB-C), BOOT button for a stuck board. No reset button: unplug to restart |
| Brick-compatible footprint and mounting | Wishbrick kits | 4 x 8 studs (31.6 x 63.6 mm). Two 4.9 mm holes on the 8 mm stud grid take standard Technic pins |
| Battery and charging | supply's carrier/core stages | **Not on rev A.** v1 ships no batteries (integration decision Dec 18). A part that moves freely uses any USB power bank on the USB-C plug. See the battery note below for rev B |

## Decisions (made without questions, as asked; each is an assumption you can overturn)

1. **ESP32-S3, not ESP32-C3.** The supply plan assumed a C3 module ($2.09). The firmware uses touch pads
   (`touchRead`), which the C3 doesn't have, and the S3 keeps the XIAO pin map, so no plan, game or wiring
   note changes. It costs about $1 more per board.
2. **WROOM-1 module, not MINI-1.** KiCad 7 ships an official footprint for the ESP32-S3-WROOM-1 and none for
   the MINI-1, and a hand-drawn footprint is the most common way a first board fails. The MINI-1 is smaller
   and has far more LCSC stock (7,642 vs 415 on Dec 16-17): worth switching for rev B once its footprint is
   checked against the datasheet.
3. **Through-hole plugs.** Servo and module plugs get pulled and pushed by hand; SMD headers tear off.
   That needs JLCPCB's Standard assembly (hand-soldered pins, $0.0164 a joint).
4. **No battery on the board** (see below).
5. **4 x 8 studs.** A 4 x 7 board would not fit the module, nine plugs and USB-C with JLCPCB's clearances.

## Pin map

| Plug | GPIO | Notes |
| --- | --- | --- |
| D0 | 1 | touch, ADC |
| D1 | 2 | touch, ADC |
| D2 | 3 | touch, ADC (strapping pin; harmless unless an eFuse is burned) |
| D3 | 4 | touch, ADC |
| D4 | 5 | touch, ADC, I2C SDA (also on the I2C plug) |
| D5 | 6 | touch, ADC, I2C SCL (also on the I2C plug) |
| D8 | 7 | touch, ADC |
| D9 | 8 | touch, ADC |
| D10 | 9 | touch, ADC |
| SPK | 10 BCLK, 11 LRCK, 12 data, 13 amp on/off | NS4168 class-D amplifier, 4-8 ohm speaker |
| LED | 21 | status light (on = powered, blinking = the Heart is talking to it) |
| USB | 19 D-, 20 D+ | native USB (code upload and serial) |
| BOOT | 0 | hold while plugging in to force the loader |

## Files

| File | What |
| --- | --- |
| `gen/design.py` | **The one source of truth**: every part, its LCSC number, position and pin-to-net table |
| `gen/build.py` | Places the parts, routes the copper (Freerouting), pours ground, runs DRC, writes Gerbers/BOM/CPL/pictures |
| `gen/schematic.py` | Writes the KiCad schematic from the same table, exports the PDF, and checks the schematic's netlist against `design.py` pin by pin |
| `gen/costs.py` | Cost per board at 10 / 100 / 1,000 |
| `gen/alive-cost.mts` | "Make it alive" cost and proposed price for real shop sets with the Core board |
| `wishbrick-core.kicad_pcb`, `.kicad_sch`, `.kicad_pro` | Open in KiCad 7 or newer |
| `fab/wishbrick-core-gerbers.zip` | Upload this to JLCPCB (2 layers, 1.6 mm, any colour, lead-free HASL) |
| `fab/wishbrick-core-bom.csv`, `fab/wishbrick-core-cpl.csv` | JLCPCB assembly parts list and placement |
| `fab/wishbrick-core-schematic.pdf` | The schematic |
| `fab/drc-report.txt`, `fab/schematic-check.txt` | Checks: **0 errors, 0 unconnected pads**; the warnings left are silkscreen text near pads and KiCad not knowing the library names |

Rebuild everything (free, no supplier contacted): KiCad 7 (`apt install kicad kicad-footprints kicad-symbols`),
Java 25, Freerouting 2.6 jar (Maven Central `app.freerouting:freerouting`), `pip install sexpdata cairosvg`, then

```
cd hardware/core-board/gen
JAVA=/usr/lib/jvm/java-25-openjdk-amd64/bin/java FREEROUTING=/path/to/freerouting.jar python3 build.py
python3 schematic.py && python3 costs.py
```

## What it costs (per board, assembled by JLCPCB, USD)

| Run | Parts | Assembly | Bare boards | Shipping to Israel | **Per board** |
| --- | --- | --- | --- | --- | --- |
| 10 | $70.13 | $91.82 | $5 (est.) | $25 (est.) | **$19.20** |
| 100 | $526.01 | $183.51 | $18 (est.) | $40 (est.) | **$7.68** |
| 1,000 | $4,383.40 | $977.33 | $110 (est.) | $120 (est.) | **$5.59** |

- Part prices: LCSC's own "from" price for each part, read Dec 12-18 2026 (the ESP32-S3 module is $3.19 of the
  $4.38 a board), raised x1.6 for 10 boards and x1.2 for 100 because small quantities sit in dearer price
  breaks (our estimate).
- Assembly: JLCPCB Standard PCBA fees from its price page (dated Oct 22 2026): $25.56 setup, $8.21 stencil,
  $3.58 hand soldering, $1.53 per unique part (20), fixtures, $0.0016 per SMD joint (148), $0.0164 per
  hand-soldered joint (31).
- **Estimates:** bare boards and shipping. JLCPCB only shows the live price after the Gerber zip is uploaded
  (uploading places nothing and costs nothing). Import VAT in Israel is not included.
- Stock to check before ordering: the module (C2913198, 415 in stock on Dec 17; WROOM-1-N4 and -N8R2 use the
  same footprint), the 10 uF capacitor (C15850, 4,280), the ESD chip (C7519, 7,995). The speaker plug
  (C3029440, XUNPU) replaces the out-of-stock JST part on the same footprint.

## What it does to the "Make it alive" price

`npx tsx hardware/core-board/gen/alive-cost.mts` (free; rules planner only). With the Core board in the
production cost table (`src/lib/production/sources.ts`: board $7.68 at 100 a month, $5.59 at 1,000; speaker
becomes just a $0.60-1 speaker):

| Shop set | Today (live price) | At 100 kits a month | At 1,000 kits a month |
| --- | --- | --- | --- |
| The Wizards' Keep (7 boards in today's plan) | $401.99 | cost $141.81, proposed **$269.99** (was $299.99) | cost $78.35, proposed **$159.99** |
| Treasure Cove (4 boards) | $214.99 | cost $69.92, proposed **$139.99** (was $159.99) | cost $41.76, proposed **$89.99** (unchanged) |

The proposals are not live: checkout still uses today's rule, and price changes are Dave's call. At 1,000 a
month the board is now about $0.59 dearer than the earlier $5 guess, so the Wizards' Keep proposal moves from
$149.99 to $159.99. The bigger lever is fewer boards per kit (the engine's fewest-boards planner): every
board left out saves about $5.59 plus a power bank.

## Battery and child safety

- **Rev A has no battery.** It runs from any USB-C charger or USB power bank, so the kit ships with no lithium
  cell: no UN38.3 transport test, no dangerous-goods shipping, no battery compartment rules.
- The 2 A resettable fuse limits what a jammed motor or a shorted plug can draw; the ESD chip protects the
  USB data lines; every plug signal has a 220 ohm resistor.
- **Rev B battery option (not designed):** a 1-cell LiPo with its own protection circuit, a charger/boost
  chip such as the IP5306 (LCSC C181692, from $0.167, Dec 14), its 1 uH inductor (LCSC stock for 1 uH parts
  was thin on Dec 18). That pulls in UN38.3 + MSDS from the cell maker, IEC 62133-2 for the cell, a
  screw-closed battery compartment, and dangerous-goods shipping rules.
- **Certification this board pulls in** (to confirm with a product-safety lawyer and a test lab before
  selling; nothing here is legal advice): the radio is a pre-certified module, so the product needs
  **FCC Part 15B** (unintentional emissions) in the US with the module's FCC ID on the label, and in the EU
  **RED 2014/53/EU** (radio, EMC and safety, using the module's reports), **RoHS**, **WEEE**, and the
  **General Product Safety Regulation**. A kit sold for children under 14 is a toy in the EU: **EN 62115**
  (electric toys) and **EN 71-1/2/3** on top. In the US, children's products need **ASTM F963** testing and a
  Children's Product Certificate (CPSIA). Israel: Ministry of Communications approval for Wi-Fi/Bluetooth
  equipment and the SII toy standard (IS 562) for toys. The v1 "14+ maker edition" decision keeps the
  toy-specific rules out; the radio, EMC and RoHS rules apply either way.
- Enclosure: the board can sit open inside a model (no voltage above 5 V). For under-14 kits, a closed brick
  case over the board is the safer route (small parts, curious fingers on a hot regulator).

## Not done yet

- Not built or powered: the first real check is a run of 10 (about $192 all in).
- The Heart role of the firmware was not compiled here (two libraries couldn't be downloaded in the build
  sandbox); the part roles compiled for both boards with the display and LED libraries stubbed out.
- JLCPCB's placement preview should be checked once when ordering: some footprints need a rotation fix there.
- **Order a first batch once Dave says yes.**
