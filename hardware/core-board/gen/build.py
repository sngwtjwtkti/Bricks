"""
Builds the Wishbrick Core board from design.py:
  1. places every part on a 4 x 8 stud board with its nets (KiCad 7 pcbnew),
  2. routes the copper with Freerouting (open source autorouter),
  3. pours ground on both sides, checks the design rules (DRC),
  4. writes the factory files: Gerbers + drill (zip), JLCPCB BOM and placement (CPL), pictures.

Run:  python3 build.py            (needs KiCad 7 and java; Freerouting jar path in FREEROUTING)
Free to run. Nothing here talks to a supplier.
"""
import csv, json, os, shutil, subprocess, sys, zipfile
import pcbnew
from design import *  # noqa

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, ".."))
NAME = "wishbrick-core"
PCB = os.path.join(OUT, NAME + ".kicad_pcb")
PRO = os.path.join(OUT, NAME + ".kicad_pro")
FREEROUTING = os.environ.get("FREEROUTING", "/home/user/tools/freerouting.jar")
mm = pcbnew.FromMM


def V(x, y):
    return pcbnew.VECTOR2I(mm(x), mm(y))


def write_project():
    """Design rules for JLCPCB's standard 2-layer process, with wider tracks for power."""
    classes = [{"name": "Default", "clearance": 0.2, "track_width": 0.25, "via_diameter": 0.6, "via_drill": 0.3,
                "diff_pair_width": 0.2, "diff_pair_gap": 0.25, "diff_pair_via_gap": 0.25, "microvia_diameter": 0.3,
                "microvia_drill": 0.1, "bus_width": 12, "line_style": 0, "pcb_color": "rgba(0, 0, 0, 0.000)",
                "schematic_color": "rgba(0, 0, 0, 0.000)", "wire_width": 6}]
    pats = []
    for net, w in POWER_NETS.items():
        cname = "P" + str(w).replace(".", "")
        if not any(c["name"] == cname for c in classes):
            c = dict(classes[0]); c.update(name=cname, track_width=w, via_diameter=0.8, via_drill=0.4); classes.append(c)
        pats.append({"netclass": cname, "pattern": net})
    pro = {
        "board": {"design_settings": {"defaults": {"board_outline_line_width": 0.1, "copper_line_width": 0.2,
                  "silk_line_width": 0.15, "silk_text_size_h": 0.8, "silk_text_size_v": 0.8, "silk_text_thickness": 0.15},
                  "rules": {"min_clearance": 0.15, "min_track_width": 0.15, "min_via_diameter": 0.5, "min_through_hole_diameter": 0.3,
                            "min_hole_to_hole": 0.25, "min_copper_edge_clearance": 0.3, "min_hole_clearance": 0.25,
                            "min_silk_clearance": 0.0, "min_text_height": 0.6, "min_text_thickness": 0.1},
                  "track_widths": [0.0, 0.25, 0.4, 0.5, 0.6], "via_dimensions": [{"diameter": 0.0, "drill": 0.0}, {"diameter": 0.6, "drill": 0.3}, {"diameter": 0.8, "drill": 0.4}]}},
        "meta": {"filename": NAME + ".kicad_pro", "version": 1},
        "net_settings": {"classes": classes, "meta": {"version": 3}, "net_colors": None,
                         "netclass_assignments": None, "netclass_patterns": pats},
        "pcbnew": {"last_paths": {}, "page_layout_descr_file": ""},
        "schematic": {"legacy_lib_dir": "", "legacy_lib_list": []},
        "sheets": [], "text_variables": {},
    }
    json.dump(pro, open(PRO, "w"), indent=2)


def outline(board):
    w, h, r = BOARD_W, BOARD_H, CORNER_R
    def seg(a, b):
        s = pcbnew.PCB_SHAPE(board); s.SetShape(pcbnew.SHAPE_T_SEGMENT); s.SetStart(V(*a)); s.SetEnd(V(*b))
        s.SetLayer(pcbnew.Edge_Cuts); s.SetWidth(mm(0.1)); board.Add(s)
    def arc(c, start, angle):
        s = pcbnew.PCB_SHAPE(board); s.SetShape(pcbnew.SHAPE_T_ARC); s.SetCenter(V(*c)); s.SetStart(V(*start))
        s.SetArcAngleAndEnd(pcbnew.EDA_ANGLE(angle, pcbnew.DEGREES_T), True); s.SetLayer(pcbnew.Edge_Cuts); s.SetWidth(mm(0.1)); board.Add(s)
    seg((r, 0), (w - r, 0)); seg((w, r), (w, h - r)); seg((w - r, h), (r, h)); seg((0, h - r), (0, r))
    arc((w - r, r), (w - r, 0), 90); arc((w - r, h - r), (w, h - r), 90); arc((r, h - r), (r, h), 90); arc((r, r), (0, r), 90)


def hole(board, x, y, i):
    fp = pcbnew.FOOTPRINT(board); fp.SetReference(f"H{i}"); fp.SetValue("Technic pin hole")
    fp.Reference().SetVisible(False); fp.Value().SetVisible(False)
    pad = pcbnew.PAD(fp); pad.SetAttribute(pcbnew.PAD_ATTRIB_NPTH); pad.SetShape(pcbnew.PAD_SHAPE_CIRCLE)
    pad.SetSize(V(HOLE_D, HOLE_D)); pad.SetDrillSize(V(HOLE_D, HOLE_D)); pad.SetLayerSet(pad.UnplatedHoleMask())
    fp.Add(pad); fp.SetAttributes(pcbnew.FP_EXCLUDE_FROM_POS_FILES | pcbnew.FP_EXCLUDE_FROM_BOM)
    fp.SetPosition(V(x, y)); board.Add(fp)


def text(board, s, x, y, size=0.8, layer=pcbnew.F_SilkS, rot=0, bold=False):
    t = pcbnew.PCB_TEXT(board); t.SetText(s); t.SetPosition(V(x, y)); t.SetLayer(layer)
    t.SetTextSize(V(size, size)); t.SetTextThickness(mm(size * (0.2 if bold else 0.15)))
    t.SetTextAngleDegrees(rot)
    if layer == pcbnew.B_SilkS: t.SetMirrored(True)
    board.Add(t)


def zone(board, layer, net, rect, rule=False):
    z = pcbnew.ZONE(board)
    if rule:
        z.SetIsRuleArea(True); z.SetDoNotAllowCopperPour(True); z.SetDoNotAllowTracks(True); z.SetDoNotAllowVias(True)
        z.SetDoNotAllowPads(False); z.SetDoNotAllowFootprints(False)
        ls = pcbnew.LSET(); ls.AddLayer(pcbnew.F_Cu); ls.AddLayer(pcbnew.B_Cu); z.SetLayerSet(ls)
    else:
        z.SetLayer(layer); z.SetNet(net); z.SetLocalClearance(mm(0.3)); z.SetMinThickness(mm(0.2))
        z.SetPadConnection(pcbnew.ZONE_CONNECTION_FULL); z.SetThermalReliefGap(mm(0.3)); z.SetThermalReliefSpokeWidth(mm(0.4))
        z.SetAssignedPriority(0)
    x0, y0, x1, y1 = rect
    o = z.Outline(); o.NewOutline()
    for px, py in [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]:
        o.Append(mm(px), mm(py))
    board.Add(z)
    return z


def place():
    board = pcbnew.BOARD()
    board.SetCopperLayerCount(2)
    ds = board.GetDesignSettings()
    ds.m_CopperEdgeClearance = mm(0.3)   # JLCPCB: 0.3 mm copper to board edge
    ds.m_HoleToHoleMin = mm(0.25)
    outline(board)
    for i, (x, y) in enumerate(HOLES, 1):
        hole(board, x, y, i)
    nets = {}
    def net(n):
        if n not in nets:
            nets[n] = pcbnew.NETINFO_ITEM(board, n); board.Add(nets[n])
        return nets[n]
    for p in PARTS:
        lib, name = p["fp"].split(":")
        fp = pcbnew.FootprintLoad(L + lib + ".pretty", name)
        if fp is None:
            sys.exit(f"missing footprint {p['fp']}")
        fp.SetReference(p["ref"]); fp.SetValue(p["value"]); fp.SetFPID(pcbnew.LIB_ID(lib, name))
        if "PinHeader" in name:
            # the nine 1x3 plugs sit side by side as one 3 x 9 block (like a servo header): drop the per-plug
            # outline and courtyard, one block outline is drawn below
            for g in fp.GraphicalItems():
                if g.GetLayer() in (pcbnew.F_SilkS, pcbnew.F_CrtYd):
                    g.SetLayer(pcbnew.Cmts_User)
        if name.startswith("ESP32"):
            # the module's ground pad has 0.2 mm thermal vias; make them 0.3 mm (JLCPCB's standard drill, no extra charge)
            for pad in fp.Pads():
                if pad.GetAttribute() == pcbnew.PAD_ATTRIB_PTH and pad.GetDrillSize().x < mm(0.3):
                    pad.SetDrillSize(V(0.3, 0.3)); pad.SetSize(V(0.6, 0.6))
        board.Add(fp)
        fp.SetPosition(V(*p["pos"])); fp.SetOrientationDegrees(p["rot"])
        if p["side"] == "B":
            fp.Flip(fp.GetPosition(), False)
        for pad in fp.Pads():
            n = p["pins"].get(pad.GetNumber())
            if n is None and pad.GetNumber().isdigit():
                n = p["pins"].get(int(pad.GetNumber()))
            if n:
                pad.SetNet(net(n))
        ref = fp.Reference(); ref.SetTextSize(V(0.8, 0.8)); ref.SetTextThickness(mm(0.15))
        ref.SetVisible(p["ref"][0] in "UJS" and not p["ref"].startswith("J") or p["ref"] in ("J1", "J11", "J12"))
        fp.Value().SetVisible(False)
        if p["ref"].startswith("J") and p["ref"] not in ("J1", "J11", "J12"):
            ref.SetVisible(False)
    # J11's ground pin and its ground mounting tab, tied directly (the pour can't reach between them)
    j11 = board.FindFootprintByReference("J11")
    pads = {p.GetNumber(): p for p in j11.Pads()}
    mp = min((p for p in j11.Pads() if p.GetNumber() == "MP"), key=lambda p: p.GetPosition().y)
    t = pcbnew.PCB_TRACK(board); t.SetStart(pads["1"].GetPosition()); t.SetEnd(mp.GetPosition()); t.SetWidth(mm(0.4))
    t.SetLayer(pcbnew.F_Cu); t.SetNet(net("GND")); board.Add(t)
    # antenna keep-out (both layers) and ground pours (both layers)
    zone(board, None, None, ANT_KEEPOUT, rule=True)
    for layer in (pcbnew.F_Cu, pcbnew.B_Cu):
        zone(board, layer, net("GND"), (0.2, 0.2, BOARD_W - 0.2, BOARD_H - 0.2))
    blk = pcbnew.PCB_SHAPE(board); blk.SetShape(pcbnew.SHAPE_T_RECT); blk.SetStart(V(X0 - 1.4, 31.6 - 1.4)); blk.SetEnd(V(X0 + 8 * 2.54 + 1.4, 31.6 + 5.08 + 1.4))
    blk.SetLayer(pcbnew.F_CrtYd); blk.SetWidth(mm(0.05)); board.Add(blk)
    blk2 = pcbnew.PCB_SHAPE(board); blk2.SetShape(pcbnew.SHAPE_T_RECT); blk2.SetStart(V(X0 - 1.4, 31.6 - 1.4)); blk2.SetEnd(V(X0 + 8 * 2.54 + 1.4, 31.6 + 5.08 + 1.4))
    blk2.SetLayer(pcbnew.F_SilkS); blk2.SetWidth(mm(0.15)); board.Add(blk2)
    # silkscreen: plug names, the row legend and the name
    for i, (label, g) in enumerate(PORTS):
        text(board, label, X0 + i * 2.54, 38.95, 0.8, bold=True)
    text(board, "S", 3.4, 31.6, 0.8, bold=True); text(board, "+", 3.4, 34.14, 0.8, bold=True); text(board, "-", 3.4, 36.68, 0.8, bold=True)
    text(board, "wishbrick core", 15.8, 27.3 + 20.4, 1.0, pcbnew.B_SilkS, bold=True)
    text(board, "rev A  2026-12", 15.8, 49.4, 0.8, pcbnew.B_SilkS)
    for i, (label, g) in enumerate(PORTS):
        text(board, label, X0 + i * 2.54, 31.6 + 2.54, 0.8, pcbnew.B_SilkS, rot=90, bold=True)
    text(board, "I2C", 2.9, 13.6, 0.8); text(board, "SPK", 26.4, 55.6, 0.8)
    text(board, "BOOT", 9.6, 55.0, 0.8)
    text(board, "PWR", 28.8, 6.9, 0.8); text(board, "LED", 3.0, 25.8, 0.8)
    pcbnew.SaveBoard(PCB, board)


def route():
    board = pcbnew.LoadBoard(PCB)
    dsn = os.path.join(HERE, "build", NAME + ".dsn"); ses = dsn[:-4] + ".ses"
    os.makedirs(os.path.dirname(dsn), exist_ok=True)
    for z in board.Zones():
        if not z.GetIsRuleArea():
            z.SetIsFilled(False)
    if not pcbnew.ExportSpecctraDSN(board, dsn):
        sys.exit("DSN export failed")
    if os.path.exists(ses):
        os.remove(ses)
    cmd = [os.environ.get("JAVA", "java"), "-jar", FREEROUTING, "-de", dsn, "-do", ses, "-mp", "40", "--gui.enabled=false"]
    print(" ".join(cmd))
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=1800)
    print(r.stdout[-2000:], r.stderr[-2000:])
    if not os.path.exists(ses):
        sys.exit("Freerouting produced no session file")
    import_ses(board, ses)
    pcbnew.ZONE_FILLER(board).Fill(board.Zones())
    pcbnew.SaveBoard(PCB, board)


def import_ses(board, ses):
    """KiCad 7's Python API can't import a Specctra session outside the editor, so read the routes ourselves."""
    import sexpdata as S
    d = S.loads(open(ses).read())
    def find(n, key):
        return [x for x in n if isinstance(x, list) and x and x[0] == S.Symbol(key)]
    routes = find(d, "routes")[0]
    res = find(routes, "resolution")[0]
    unit_mm = {"um": 1e-3, "mm": 1.0, "mil": 0.0254}[str(res[1])] / float(res[2])
    def P(x, y):
        return pcbnew.VECTOR2I(mm(float(x) * unit_mm), mm(-float(y) * unit_mm))
    vias = {}
    for ps in find(find(routes, "library_out")[0], "padstack") if find(routes, "library_out") else []:
        name = str(ps[1])
        shapes = find(ps, "shape")
        dia = None
        for sh in shapes:
            c = sh[1]
            if isinstance(c, list) and str(c[0]) == "circle":
                dia = float(c[2]) * unit_mm
        vias[name] = dia
    layers = {"F.Cu": pcbnew.F_Cu, "B.Cu": pcbnew.B_Cu}
    n_tracks = n_vias = 0
    for net in find(find(routes, "network_out")[0], "net"):
        ni = board.FindNet(str(net[1]))
        for w in find(net, "wire"):
            path = find(w, "path")[0]
            layer, width, pts = layers[str(path[1])], float(path[2]) * unit_mm, path[3:]
            xy = [P(pts[i], pts[i + 1]) for i in range(0, len(pts) - 1, 2)]
            for a, c in zip(xy, xy[1:]):
                t = pcbnew.PCB_TRACK(board); t.SetStart(a); t.SetEnd(c); t.SetWidth(mm(width)); t.SetLayer(layer); t.SetNet(ni)
                board.Add(t); n_tracks += 1
        for v in find(net, "via"):
            name = str(v[1]); dia = vias.get(name) or 0.6
            drill = 0.4 if dia >= 0.75 else 0.3
            via = pcbnew.PCB_VIA(board); via.SetPosition(P(v[2], v[3])); via.SetWidth(mm(dia)); via.SetDrill(mm(drill)); via.SetNet(ni)
            board.Add(via); n_vias += 1
    print("imported", n_tracks, "track segments and", n_vias, "vias")


def stitch():
    """Ground stitching vias in open copper so both ground pours act as one."""
    board = pcbnew.LoadBoard(PCB)
    gnd = board.FindNet("GND")
    pcbnew.ZONE_FILLER(board).Fill(board.Zones())
    added = 0
    for y in [x * 0.5 for x in range(4, int(BOARD_H * 2) - 3)]:
        for x in [x * 0.5 for x in range(3, int(BOARD_W * 2) - 2)]:
            if (x * 2) % 6 or (y * 2) % 6:
                continue  # one candidate every 3 mm
            pt = V(x, y)
            ax0, ay0, ax1, ay1 = ANT_KEEPOUT
            if ax0 - 1 <= x <= ax1 + 1 and y <= ay1 + 1:
                continue
            ok = all((p.GetPosition() - pt).EuclideanNorm() > mm(1.6) for f in board.GetFootprints() for p in f.Pads() if p.GetDrillSize().x > 0)
            import math
            ring = [pt] + [V(x + 0.75 * math.cos(a * math.pi / 4), y + 0.75 * math.sin(a * math.pi / 4)) for a in range(8)]
            for z in board.Zones():
                if z.GetIsRuleArea() or z.GetNetname() != "GND":
                    continue
                if not all(z.HitTestFilledArea(z.GetLayer(), q, 0) for q in ring):
                    ok = False
            if not ok:
                continue
            via = pcbnew.PCB_VIA(board); via.SetPosition(pt); via.SetWidth(mm(0.6)); via.SetDrill(mm(0.3)); via.SetNet(gnd)
            board.Add(via); added += 1
    pcbnew.ZONE_FILLER(board).Fill(board.Zones())
    pcbnew.SaveBoard(PCB, board)
    print("stitching vias", added)


def drc():
    board = pcbnew.LoadBoard(PCB)
    rpt = os.path.join(OUT, "fab", "drc-report.txt"); os.makedirs(os.path.dirname(rpt), exist_ok=True)
    pcbnew.WriteDRCReport(board, rpt, pcbnew.EDA_UNITS_MILLIMETRES, True)
    t = open(rpt).read()
    print("\n".join(l for l in t.splitlines() if l.startswith("**")))
    return t


def fab():
    fabdir = os.path.join(OUT, "fab"); g = os.path.join(HERE, "build", "gerbers")
    shutil.rmtree(g, ignore_errors=True); os.makedirs(g)
    layers = "F.Cu,B.Cu,F.Paste,B.Paste,F.SilkS,B.SilkS,F.Mask,B.Mask,Edge.Cuts"
    subprocess.run(["kicad-cli", "pcb", "export", "gerbers", "--layers", layers, "--subtract-soldermask", "--no-x2", "-o", g + "/", PCB], check=True)
    subprocess.run(["kicad-cli", "pcb", "export", "drill", "--format", "excellon", "--drill-origin", "absolute",
                    "--excellon-separate-th", "--generate-map", "--map-format", "gerberx2", "-o", g + "/", PCB], check=True)
    z = os.path.join(fabdir, NAME + "-gerbers.zip")
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
        for f in sorted(os.listdir(g)):
            zf.write(os.path.join(g, f), f)
    # placement (CPL) for JLCPCB
    pos = os.path.join(HERE, "build", "pos.csv")
    subprocess.run(["kicad-cli", "pcb", "export", "pos", "--format", "csv", "--units", "mm", "--side", "both", "-o", pos, PCB], check=True)
    rows = list(csv.DictReader(open(pos)))
    parts = {p["ref"]: p for p in PARTS}
    with open(os.path.join(fabdir, NAME + "-cpl.csv"), "w", newline="") as f:
        w = csv.writer(f); w.writerow(["Designator", "Mid X", "Mid Y", "Layer", "Rotation"])
        for r in rows:
            if r["Ref"] not in parts or parts[r["Ref"]]["dnp"]:
                continue
            w.writerow([r["Ref"], f'{float(r["PosX"]):.3f}mm', f'{float(r["PosY"]):.3f}mm', "Top" if r["Side"] == "top" else "Bottom", f'{float(r["Rot"]):.0f}'])
    # BOM for JLCPCB: one line per LCSC part
    groups = {}
    for p in PARTS:
        if p["dnp"]:
            continue
        k = (p["lcsc"], p["fp"])
        groups.setdefault(k, []).append(p)
    with open(os.path.join(fabdir, NAME + "-bom.csv"), "w", newline="") as f:
        w = csv.writer(f); w.writerow(["Comment", "Designator", "Footprint", "LCSC Part #", "Quantity"])
        for (lcsc, fpn), ps in sorted(groups.items(), key=lambda kv: kv[1][0]["ref"]):
            values = {p["value"] for p in ps}
            w.writerow([values.pop() if len(values) == 1 else ps[0]["mpn"], ",".join(p["ref"] for p in ps), fpn.split(":")[1], lcsc, len(ps)])
    # pictures
    for side, lay in (("top", "F.Cu,F.SilkS,F.Mask,Edge.Cuts"), ("bottom", "B.Cu,B.SilkS,B.Mask,Edge.Cuts")):
        svg = os.path.join(fabdir, f"{NAME}-{side}.svg")
        args = ["kicad-cli", "pcb", "export", "svg", "--layers", lay, "--page-size-mode", "2", "--exclude-drawing-sheet", "-o", svg, PCB]
        if side == "bottom":
            args.insert(4, "--mirror")
        subprocess.run(args, check=True)
    print("fab files in", fabdir)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["place", "route", "stitch", "drc", "fab"]
    write_project()
    for s in steps:
        globals()[s]()
