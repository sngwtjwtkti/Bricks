"""
Wishbrick Core board, rev A: the single source of truth.

Every part and every connection lives here. build.py turns it into the KiCad board, the routed copper,
the factory files and the parts lists; schematic.py turns the same data into the KiCad schematic.
Change a part or a wire here, run `python3 build.py`, and everything else follows.

Coordinates are millimetres from the board's top-left corner; y grows downward (KiCad's convention).
The board is a 4 x 8 stud plate (31.6 x 63.6 mm) so it sits on, or inside, a brick model.
"""

STUD = 8.0
BOARD_W = 4 * STUD - 0.4   # 31.6 mm: a 4-stud brick wall is 32 mm, minus the usual 0.2 mm play each side
BOARD_H = 8 * STUD - 0.4   # 63.6 mm
CORNER_R = 1.0

# Technic-pin holes (4.8 mm pin) on the stud grid, so the board can be pinned straight onto beams.
HOLES = [(3.8, 59.8), (27.8, 59.8)]
HOLE_D = 4.9

# The XIAO ESP32S3 pin names the WAKU firmware and the planner already use, and the GPIO behind each.
# The Core board keeps exactly the same GPIOs, so every existing plan, game and pin label works unchanged.
PORTS = [  # (label, gpio)
    ("D0", 1), ("D1", 2), ("D2", 3), ("D3", 4), ("D4", 5), ("D5", 6), ("D8", 7), ("D9", 8), ("D10", 9),
]

L = "/usr/share/kicad/footprints/"


def P(ref, value, lib_fp, pos, rot=0, lcsc="", mpn="", sym="", pins=None, dnp=False, side="F", note=""):
    """One part. pins = {pad number: net name}. sym = 'Lib:Symbol' for the schematic."""
    return dict(ref=ref, value=value, fp=lib_fp, pos=pos, rot=rot, lcsc=lcsc, mpn=mpn, sym=sym, pins=pins or {}, dnp=dnp, side=side, note=note)


PARTS = []
add = PARTS.append

# ---- the brain: ESP32-S3 module (same chip as the XIAO ESP32S3) ----
mod = {1: "GND", 40: "GND", 41: "GND", 2: "+3V3", 3: "EN", 27: "IO0",
       13: "USB_DN", 14: "USB_DP",
       18: "I2S_BCLK", 19: "I2S_LRCK", 20: "I2S_DIN", 21: "AMP_EN", 23: "LED_USER"}
gpio_pad = {1: 39, 2: 38, 3: 15, 4: 4, 5: 5, 6: 6, 7: 7, 8: 12, 9: 17}   # module pad for each GPIO
for label, g in PORTS:
    mod[gpio_pad[g]] = f"GPIO_{label}"
add(P("U1", "ESP32-S3-WROOM-1-N8", "RF_Module:ESP32-S3-WROOM-1", (16.4, 12.75), 0, "C2913198", "ESP32-S3-WROOM-1-N8",
      "RF_Module:ESP32-S3-WROOM-1", mod,
      note="Wi-Fi + Bluetooth module, 8 MB flash. Same ESP32-S3 chip as the XIAO, so the firmware is unchanged."))

# ---- the nine universal plugs: SIG / 5V / GND, servo-plug order, labelled with the XIAO pin names ----
X0 = 5.64
for i, (label, g) in enumerate(PORTS):
    x = X0 + i * 2.54
    add(P(f"R{i+1}", "220R", "Resistor_SMD:R_0603_1608Metric", (x, 28.3), 90, "C22962", "0603WAF2200T5E", "Device:R",
          {1: f"GPIO_{label}", 2: f"SIG_{label}"}, note=f"Protects GPIO{g} from a short or a 5 V mistake on plug {label}"))
    add(P(f"J{i+2}", f"{label}", "Connector_PinHeader_2.54mm:PinHeader_1x03_P2.54mm_Vertical", (x, 31.6), 0, "C124376",
          "B-2100S03P-A110", "Connector_Generic:Conn_01x03", {1: f"SIG_{label}", 2: "+5V", 3: "GND"},
          note=f"Plug {label}: servo, motor, LED strip, sensor, switch module or sound module"))

# ---- screen plug: 4-pin JST-SH (Qwiic/STEMMA QT order) on D4 (SDA) / D5 (SCL) ----
add(P("J11", "I2C", "Connector_JST:JST_SH_SM04B-SRSS-TB_1x04-1MP_P1.00mm_Horizontal", (3.3, 17.4), 270, "C160404",
      "SM04B-SRSS-TB(LF)(SN)", "Connector_Generic:Conn_01x04", {1: "GND", 2: "+3V3", 3: "GPIO_D4", 4: "GPIO_D5", "MP": "GND"},
      note="Plug-in OLED screen (Qwiic cable). Uses D4/D5, exactly like the planner's display rule"))

# ---- buttons ----
add(P("SW1", "BOOT", "Button_Switch_SMD:SW_Push_1P1T_XKB_TS-1187A", (9.6, 51.0), 90, "C318884", "TS-1187A-B-A-B",
      "Switch:SW_Push", {1: "IO0", 2: "GND"}, note="Hold while plugging in USB to force the loader (rarely needed: USB loads code on its own). No reset button: unplug to restart"))
add(P("R10", "10k", "Resistor_SMD:R_0603_1608Metric", (2.2, 11.4), 0, "C25804", "0603WAF1002T5E", "Device:R",
      {1: "+3V3", 2: "EN"}, note="EN pull-up"))
add(P("C1", "1uF", "Capacitor_SMD:C_0603_1608Metric", (5.0, 11.8), 90, "C15849", "CL10A105KB8NNNC", "Device:C",
      {1: "EN", 2: "GND"}, note="EN delay so the module starts cleanly"))
add(P("R11", "10k", "Resistor_SMD:R_0603_1608Metric", (28.8, 13.0), 0, "C25804", "0603WAF1002T5E", "Device:R",
      {1: "+3V3", 2: "IO0"}, note="IO0 pull-up (run mode)"))

# ---- sound: I2S class-D amplifier + 2-pin speaker plug ----
add(P("U4", "NS4168", "Package_SO:SOIC-8-1EP_3.9x4.9mm_P1.27mm_EP2.41x3.3mm", (22.2, 42.8), 0, "C910588", "NS4168",
      "wishbrick:NS4168", {1: "AMP_EN", 2: "I2S_LRCK", 3: "I2S_BCLK", 4: "I2S_DIN", 5: "SPK_N", 6: "+5V", 7: "GND", 8: "SPK_P", 9: "GND"},
      note="2.5 W mono amplifier: sounds come from the board's own flash, no MP3 module or microSD"))
add(P("R12", "100k", "Resistor_SMD:R_0603_1608Metric", (16.8, 45.6), 0, "C25803", "0603WAF1003T5E", "Device:R",
      {1: "AMP_EN", 2: "GND"}, note="Keeps the amplifier off (silent) until the firmware turns it on"))
add(P("C9", "10uF", "Capacitor_SMD:C_0805_2012Metric", (16.7, 41.6), 90, "C15850", "CL21A106KAYNNNE", "Device:C",
      {1: "+5V", 2: "GND"}, note="Amplifier supply"))
add(P("C10", "1uF", "Capacitor_SMD:C_0603_1608Metric", (14.6, 41.6), 90, "C15849", "CL10A105KB8NNNC", "Device:C",
      {1: "+5V", 2: "GND"}, note="Amplifier supply, high frequency"))
add(P("J12", "SPEAKER", "Connector_JST:JST_PH_S2B-PH-SM4-TB_1x02-1MP_P2.00mm_Horizontal", (26.4, 50.6), 90, "C3029440",
      "WAFER-PH2.0-2PWB", "Connector_Generic:Conn_01x02", {1: "SPK_P", 2: "SPK_N"},
      note="Speaker plug (4-8 ohm, 1-3 W). XUNPU part in place of the out-of-stock JST S2B-PH-SM4-TB, same footprint"))

# ---- lights ----
add(P("D1", "PWR", "LED_SMD:LED_0603_1608Metric", (28.8, 8.4), 0, "C2286", "KT-0603R", "Device:LED", {1: "GND", 2: "LED_PWR"},
      note="Power light"))
add(P("R13", "1k", "Resistor_SMD:R_0603_1608Metric", (28.8, 10.2), 0, "C21190", "0603WAF1001T5E", "Device:R", {1: "+3V3", 2: "LED_PWR"}))
add(P("D2", "USER", "LED_SMD:LED_0603_1608Metric", (3.0, 22.6), 180, "C2286", "KT-0603R", "Device:LED", {1: "GND", 2: "LED_U"},
      note="Status light the firmware blinks (GPIO21, on = high)"))
add(P("R14", "1k", "Resistor_SMD:R_0603_1608Metric", (3.0, 24.4), 180, "C21190", "0603WAF1001T5E", "Device:R", {1: "LED_USER", 2: "LED_U"}))

# ---- power: USB-C in, 2 A resettable fuse, 3.3 V regulator ----
add(P("J1", "USB-C", "Connector_USB:USB_C_Receptacle_HRO_TYPE-C-31-M-12", (15.8, 60.5), 0, "C165948", "TYPE-C-31-M-12",
      "Connector:USB_C_Receptacle_USB2.0_16P",
      {"A1": "GND", "B12": "GND", "B1": "GND", "A12": "GND", "A4": "VBUS", "B9": "VBUS", "B4": "VBUS", "A9": "VBUS",
       "A5": "CC1", "B5": "CC2", "A6": "USB_DP", "B6": "USB_DP", "A7": "USB_DN", "B7": "USB_DN", "S1": "GND"},
      note="Power (any USB charger or power bank) and code upload. No USB-serial chip needed: the ESP32-S3 speaks USB itself"))
add(P("R15", "5.1k", "Resistor_SMD:R_0603_1608Metric", (8.9, 58.4), 90, "C23186", "0603WAF5101T5E", "Device:R", {1: "CC1", 2: "GND"},
      note="Tells a USB-C charger we want 5 V"))
add(P("R16", "5.1k", "Resistor_SMD:R_0603_1608Metric", (22.7, 58.4), 90, "C23186", "0603WAF5101T5E", "Device:R", {1: "CC2", 2: "GND"}))
add(P("U3", "USBLC6-2SC6", "Package_TO_SOT_SMD:SOT-23-6", (14.9, 48.8), 0, "C7519", "USBLC6-2SC6", "Power_Protection:USBLC6-2SC6",
      {1: "USB_DP", 2: "GND", 3: "USB_DN", 4: "USB_DN", 5: "VBUS", 6: "USB_DP"},
      note="Static (ESD) protection on the USB data lines"))
add(P("F1", "2A PTC", "Fuse:Fuse_1812_4532Metric", (19.3, 50.0), 90, "C20812", "SMD1812P200TF16", "Device:Polyfuse",
      {1: "VBUS", 2: "+5V"}, note="Resettable fuse: a jammed motor or a shorted plug can't cook the board or the charger"))
add(P("U2", "AMS1117-3.3", "Package_TO_SOT_SMD:SOT-223-3_TabPin2", (6.6, 43.3), 0, "C6186", "AMS1117-3.3", "Regulator_Linear:AMS1117-3.3",
      {1: "GND", 2: "+3V3", 3: "+5V"}, note="5 V to 3.3 V for the module"))
add(P("C6", "10uF", "Capacitor_SMD:C_0805_2012Metric", (13.4, 45.6), 0, "C15850", "CL21A106KAYNNNE", "Device:C", {1: "+5V", 2: "GND"}))
add(P("C2", "10uF", "Capacitor_SMD:C_0805_2012Metric", (12.4, 41.6), 90, "C15850", "CL21A106KAYNNNE", "Device:C", {1: "+3V3", 2: "GND"}))
add(P("C3", "10uF", "Capacitor_SMD:C_0805_2012Metric", (2.2, 8.0), 0, "C15850", "CL21A106KAYNNNE", "Device:C", {1: "+3V3", 2: "GND"},
      note="At the module's supply pin"))
add(P("C4", "100nF", "Capacitor_SMD:C_0603_1608Metric", (5.0, 8.6), 90, "C14663", "CC0603KRX7R9BB104", "Device:C", {1: "+3V3", 2: "GND"}))
add(P("C5", "100nF", "Capacitor_SMD:C_0603_1608Metric", (14.9, 51.6), 0, "C14663", "CC0603KRX7R9BB104", "Device:C", {1: "VBUS", 2: "GND"}))
add(P("C7", "100uF", "Capacitor_SMD:C_1206_3216Metric", (28.8, 42.8), 90, "C15008", "CL31A107MQHNNNE", "Device:C", {1: "+5V", 2: "GND"},
      note="Reserve for servos starting together (stops brown-out restarts)"))
add(P("C8", "100uF", "Capacitor_SMD:C_1206_3216Metric", (4.0, 49.5), 0, "C15008", "CL31A107MQHNNNE", "Device:C", {1: "+5V", 2: "GND"}))

# Nets drawn thicker and routed first.
POWER_NETS = {"GND": 0.5, "+5V": 0.6, "VBUS": 0.6, "+3V3": 0.4, "SPK_P": 0.4, "SPK_N": 0.4}
# Antenna keep-out: no copper under or beside the module's antenna (top 6.5 mm of the module).
ANT_KEEPOUT = (0.0, 0.0, BOARD_W, 6.4)  # whole width, as the module footprint asks
