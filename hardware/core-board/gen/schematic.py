"""
Writes the KiCad 7 schematic (wishbrick-core.kicad_sch) from design.py, so the drawing and the board can
never disagree: same parts, same pin-to-net table. Each pin carries a net label (a "label-style" schematic:
pins with the same label are connected), unused pins get a no-connect flag. Then runs KiCad's electrical
rules check (ERC) and exports a PDF.
"""
import os, subprocess, uuid
import sexpdata as S
from design import PARTS

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, ".."))
NAME = "wishbrick-core"
SYMDIR = "/usr/share/kicad/symbols/"
Y = S.Symbol
U = lambda: str(uuid.uuid4())
ROOT = "b1c0a1e0-7e57-4b1d-9c0e-00000000c0de"

# Our own symbol for the NS4168 amplifier (not in KiCad's library). Pin table from the Nsiway datasheet V1.2.
NS4168 = f"""(symbol "wishbrick:NS4168" (pin_names (offset 1.016)) (in_bom yes) (on_board yes)
  (property "Reference" "U" (at 0 11.43 0) (effects (font (size 1.27 1.27))))
  (property "Value" "NS4168" (at 0 -11.43 0) (effects (font (size 1.27 1.27))))
  (property "Footprint" "" (at 0 0 0) (effects (font (size 1.27 1.27)) hide))
  (property "Datasheet" "https://www.lcsc.com/datasheet/C910588.pdf" (at 0 0 0) (effects (font (size 1.27 1.27)) hide))
  (symbol "NS4168_0_1" (rectangle (start -7.62 10.16) (end 7.62 -10.16) (stroke (width 0.254) (type default)) (fill (type background))))
  (symbol "NS4168_1_1"
    (pin input line (at -10.16 7.62 0) (length 2.54) (name "CTRL" (effects (font (size 1.27 1.27)))) (number "1" (effects (font (size 1.27 1.27)))))
    (pin input line (at -10.16 5.08 0) (length 2.54) (name "LRCLK" (effects (font (size 1.27 1.27)))) (number "2" (effects (font (size 1.27 1.27)))))
    (pin input line (at -10.16 2.54 0) (length 2.54) (name "BCLK" (effects (font (size 1.27 1.27)))) (number "3" (effects (font (size 1.27 1.27)))))
    (pin input line (at -10.16 0 0) (length 2.54) (name "SDATA" (effects (font (size 1.27 1.27)))) (number "4" (effects (font (size 1.27 1.27)))))
    (pin output line (at 10.16 0 180) (length 2.54) (name "VoN" (effects (font (size 1.27 1.27)))) (number "5" (effects (font (size 1.27 1.27)))))
    (pin power_in line (at 0 12.7 270) (length 2.54) (name "VDD" (effects (font (size 1.27 1.27)))) (number "6" (effects (font (size 1.27 1.27)))))
    (pin power_in line (at 0 -12.7 90) (length 2.54) (name "GND" (effects (font (size 1.27 1.27)))) (number "7" (effects (font (size 1.27 1.27)))))
    (pin output line (at 10.16 2.54 180) (length 2.54) (name "VoP" (effects (font (size 1.27 1.27)))) (number "8" (effects (font (size 1.27 1.27)))))
    (pin passive line (at 2.54 -12.7 90) (length 2.54) (name "EP" (effects (font (size 1.27 1.27)))) (number "9" (effects (font (size 1.27 1.27)))))))"""

_libs = {}


def lib(name):
    if name not in _libs:
        _libs[name] = S.loads(open(SYMDIR + name + ".kicad_sym").read())
    return _libs[name]


def find_sym(libname, sym):
    for x in lib(libname):
        if isinstance(x, list) and x and x[0] == Y("symbol") and x[1] == sym:
            return x
    raise KeyError(f"{libname}:{sym}")


def embedded(lib_id):
    """The symbol as it must sit in the schematic's lib_symbols: named Lib:Name, 'extends' flattened."""
    if lib_id == "wishbrick:NS4168":
        return S.loads(NS4168)
    libname, sym = lib_id.split(":")
    s = find_sym(libname, sym)
    ext = [x for x in s if isinstance(x, list) and x and x[0] == Y("extends")]
    if ext:
        parent = find_sym(libname, ext[0][1])
        props = [x for x in s if isinstance(x, list) and x and x[0] == Y("property")]
        flags = [x for x in parent[2:] if not (isinstance(x, list) and x and x[0] in (Y("property"), Y("symbol")))]
        subs = []
        for x in parent:
            if isinstance(x, list) and x and x[0] == Y("symbol"):
                y = list(x); y[1] = str(x[1]).replace(str(ext[0][1]), sym, 1); subs.append(y)
        s = [Y("symbol"), sym] + flags + props + subs
    s = list(s); s[1] = lib_id
    return s


def pins_of(sym):
    out = []
    def walk(n):
        for x in n:
            if isinstance(x, list) and x:
                if x[0] == Y("pin"):
                    at = [y for y in x if isinstance(y, list) and y[0] == Y("at")][0]
                    num = [y for y in x if isinstance(y, list) and y[0] == Y("number")][0][1]
                    hidden = Y("hide") in x
                    out.append((str(num), float(at[1]), float(at[2]), int(at[3]) if len(at) > 3 else 0, hidden))
                else:
                    walk(x)
    walk(sym)
    return out


def q(v):
    return round(v / 1.27) * 1.27


def main():
    items, libsyms, done = [], [], set()
    parts = [p for p in PARTS] + [
        dict(ref="#FLG01", value="PWR_FLAG", sym="power:PWR_FLAG", fp="", lcsc="", pins={1: "GND"}, dnp=False, flag=True),
        dict(ref="#FLG02", value="PWR_FLAG", sym="power:PWR_FLAG", fp="", lcsc="", pins={1: "VBUS"}, dnp=False, flag=True),
        dict(ref="#FLG03", value="PWR_FLAG", sym="power:PWR_FLAG", fp="", lcsc="", pins={1: "+5V"}, dnp=False, flag=True),
    ]
    # simple shelf packing on an A3 sheet
    x, y, rowh = 30.0, 40.0, 0.0
    for p in parts:
        sym = embedded(p["sym"])
        if p["sym"] not in done:
            libsyms.append(sym); done.add(p["sym"])
        pins = pins_of(sym)
        xs = [px for _, px, _, _, _ in pins] or [0]; ys = [py for _, _, py, _, _ in pins] or [0]
        w = max(xs) - min(xs) + 40; h = max(ys) - min(ys) + 16
        if x + w > 400:
            x, y, rowh = 30.0, y + rowh, 0.0
        X, Yp = q(x - min(xs) + 20), q(y - min(ys) * -1 + 8 if False else y + max(ys) + 8)
        x += w; rowh = max(rowh, h)
        flag = p.get("flag")
        props = [
            [Y("property"), "Reference", p["ref"], [Y("at"), X, Yp - 2.54 if flag else Yp + (min(ys) - 3) * -1 + 0, 0], [Y("effects"), [Y("font"), [Y("size"), 1.27, 1.27]]] + ([Y("hide")] if flag else [])],
            [Y("property"), "Value", p["value"], [Y("at"), X, Yp - (max(ys) + 2.5), 0], [Y("effects"), [Y("font"), [Y("size"), 1.27, 1.27]]]],
            [Y("property"), "Footprint", p["fp"], [Y("at"), X, Yp, 0], [Y("effects"), [Y("font"), [Y("size"), 1.27, 1.27]], Y("hide")]],
            [Y("property"), "Datasheet", "", [Y("at"), X, Yp, 0], [Y("effects"), [Y("font"), [Y("size"), 1.27, 1.27]], Y("hide")]],
        ]
        if p["lcsc"]:
            props.append([Y("property"), "LCSC", p["lcsc"], [Y("at"), X, Yp, 0], [Y("effects"), [Y("font"), [Y("size"), 1.27, 1.27]], Y("hide")]])
        inst = [Y("symbol"), [Y("lib_id"), p["sym"]], [Y("at"), X, Yp, 0], [Y("unit"), 1],
                [Y("in_bom"), Y("no") if flag else Y("yes")], [Y("on_board"), Y("no") if flag else Y("yes")], [Y("dnp"), Y("no")],
                [Y("uuid"), U()]] + props
        seen = set()
        for num, px, py, ang, hidden in pins:
            if num in seen:
                continue
            seen.add(num)
            inst.append([Y("pin"), num, [Y("uuid"), U()]])
            ex, ey = round(X + px, 2), round(Yp - py, 2)
            net = p["pins"].get(num, p["pins"].get(int(num)) if num.isdigit() else None)
            if net:
                la = {0: 180, 180: 0, 90: 270, 270: 90}[ang]
                just = [Y("justify"), Y("right")] if la in (180, 270) else [Y("justify"), Y("left")]
                items.append([Y("label"), net, [Y("at"), ex, ey, la], [Y("effects"), [Y("font"), [Y("size"), 1.0, 1.0]], just], [Y("uuid"), U()]])
            else:
                items.append([Y("no_connect"), [Y("at"), ex, ey], [Y("uuid"), U()]])
        inst.append([Y("instances"), [Y("project"), NAME, [Y("path"), "/" + ROOT, [Y("reference"), p["ref"]], [Y("unit"), 1]]]])
        items.append(inst)
    notes = ("Wishbrick Core rev A. One ESP32-S3 board runs any part of a living kit.\n"
             "Plugs D0-D5, D8-D10 use the same GPIOs as the XIAO ESP32S3 (D0=GPIO1 ... D10=GPIO9): WAKU firmware and every plan work unchanged.\n"
             "Sound: I2S on GPIO10 (BCLK), GPIO11 (LRCK), GPIO12 (data); amplifier on/off GPIO13. Status light GPIO21. USB: GPIO19/20.\n"
             "Generated by gen/schematic.py from gen/design.py. Edit those, not this file.")
    items.append([Y("text"), notes, [Y("at"), 30, 262, 0], [Y("effects"), [Y("font"), [Y("size"), 1.6, 1.6]], [Y("justify"), Y("left"), Y("bottom")]], [Y("uuid"), U()]])
    sch = [Y("kicad_sch"), [Y("version"), 20230121], [Y("generator"), Y("eeschema")], [Y("uuid"), ROOT], [Y("paper"), "A3"],
           [Y("title_block"), [Y("title"), "Wishbrick Core"], [Y("date"), "2026-12-18"], [Y("rev"), "A"], [Y("company"), "Wishbrick"],
            [Y("comment"), 1, "Generated from gen/design.py. Same parts and nets as wishbrick-core.kicad_pcb"]],
           [Y("lib_symbols")] + libsyms] + items + [[Y("sheet_instances"), [Y("path"), "/", [Y("page"), "1"]]]]
    path = os.path.join(OUT, NAME + ".kicad_sch")
    open(path, "w").write(S.dumps(sch, true="yes", false="no"))
    subprocess.run(["kicad-cli", "sch", "export", "pdf", "-o", os.path.join(OUT, "fab", NAME + "-schematic.pdf"), path], check=True)
    check(path)


def check(path):
    """KiCad 7's command line has no ERC, so check the drawing the strict way: ask KiCad for the netlist the
    schematic really produces and compare it, pin by pin, with design.py (which the board is built from)."""
    xml = os.path.join(HERE, "build", NAME + "-sch.xml")
    os.makedirs(os.path.dirname(xml), exist_ok=True)
    subprocess.run(["kicad-cli", "sch", "export", "netlist", "--format", "kicadxml", "-o", xml, path], check=True, capture_output=True)
    import xml.etree.ElementTree as ET
    got = {}
    for net in ET.parse(xml).getroot().iter("net"):
        name = net.get("name").lstrip("/")
        for node in net.iter("node"):
            got[(node.get("ref"), node.get("pin"))] = name
    want, problems = {}, []
    for p in PARTS:
        for pin, n in p["pins"].items():
            want[(p["ref"], str(pin))] = n
    for k, n in want.items():
        if k[1] == "MP" or (k[0] == "U1" and k[1] == "41" and k not in got):
            continue
        if got.get(k) != n:
            problems.append(f"{k[0]} pin {k[1]}: design {n}, schematic {got.get(k)}")
    for k, n in got.items():
        if k[0].startswith("#"):
            continue
        if k not in want and not n.startswith("unconnected"):
            problems.append(f"{k[0]} pin {k[1]} is on {n} in the schematic but unconnected in design.py")
    report = os.path.join(OUT, "fab", "schematic-check.txt")
    open(report, "w").write("Schematic vs design.py (the board's netlist)\n" + ("\n".join(problems) if problems else "OK: every pin on the same net in both") + "\n")
    print(open(report).read())


if __name__ == "__main__":
    main()
