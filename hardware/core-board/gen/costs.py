"""
What one Wishbrick Core board costs at 10, 100 and 1,000 boards, assembled by JLCPCB.

Part prices: LCSC "from" price (its biggest-quantity price) read on lcsc.com between Dec 12 and Dec 18 2026,
raised for small runs (x1.6 at 10 boards, x1.2 at 100, x1.0 at 1,000; our estimate, because small quantities
sit in dearer price breaks). Assembly fees: jlcpcb.com/help/article/pcb-assembly-price (page dated
Oct 22 2026, read Dec 18 2026), Standard PCBA (needed for the through-hole plugs). Bare board and shipping:
OUR ESTIMATES: JLCPCB's live quote only shows after uploading the Gerbers, which places nothing and costs
nothing; do that before ordering. Prices change; nothing here is a quote.
"""
import json, os
from design import PARTS

FROM_PRICE = {  # LCSC code -> USD "from" price, date read
    "C2913198": (3.1911, "2026-12-17"), "C6186": (0.1062, "2026-12-18"), "C7519": (0.0892, "2026-12-17"),
    "C910588": (0.3651, "2026-12-15"), "C165948": (0.0975, "2026-12-18"), "C124376": (0.0153, "2026-12-12"),
    "C160404": (0.1322, "2026-12-18"), "C3029440": (0.0316, "2026-12-01"), "C20812": (0.0551, "2026-12-18"),
    "C318884": (0.0102, "2026-12-18"), "C2286": (0.0036, "2026-12-17"), "C22962": (0.0008, "2026-12-16"),
    "C25804": (0.0010, "2026-12-18"), "C25803": (0.0011, "2026-12-17"), "C21190": (0.0007, "2026-12-17"),
    "C23186": (0.0007, "2026-12-18"), "C15849": (0.0047, "2026-12-17"), "C15850": (0.0112, "2026-12-18"),
    "C14663": (0.0021, "2026-12-18"), "C15008": (0.0444, "2026-12-17"),
}
SMALL_RUN = {10: 1.6, 100: 1.2, 1000: 1.0}
# JLCPCB Standard PCBA, from the fee page (Oct 22 2026)
SETUP, STENCIL, HAND_SOLDER_ORDER, FEEDER_PER_UNIQUE = 25.56, 8.21, 3.58, 1.53
SMT_JOINT, THT_JOINT = 0.0016, 0.0164
FIXTURE = {10: 16.42, 100: 41.04, 1000: 164.18}
SMT_JOINTS, THT_JOINTS = 148, 31          # counted on the routed board (27 plug pins + 4 USB shell legs)
BARE_PCB = {10: 5.0, 100: 18.0, 1000: 110.0}   # ESTIMATE, 2-layer 31.6 x 63.6 mm, green, HASL lead-free
SHIPPING = {10: 25.0, 100: 40.0, 1000: 120.0}  # ESTIMATE, DHL/FedEx to Israel


def table():
    unit_parts = sum(FROM_PRICE[p["lcsc"]][0] for p in PARTS if not p["dnp"])
    unique = len({p["lcsc"] for p in PARTS if not p["dnp"]})
    rows = {}
    for n in (10, 100, 1000):
        parts = unit_parts * SMALL_RUN[n] * n
        assembly = SETUP + STENCIL + HAND_SOLDER_ORDER + FIXTURE[n] + FEEDER_PER_UNIQUE * unique + (SMT_JOINTS * SMT_JOINT + THT_JOINTS * THT_JOINT) * n
        total = parts + assembly + BARE_PCB[n] + SHIPPING[n]
        rows[n] = dict(boards=n, parts=round(parts, 2), assembly=round(assembly, 2), bare_pcb=BARE_PCB[n], shipping=SHIPPING[n],
                       total=round(total, 2), per_board=round(total / n, 2))
    return dict(parts_per_board_at_from_price=round(unit_parts, 3), unique_parts=unique, runs=rows)


if __name__ == "__main__":
    t = table()
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "fab", "cost.json")
    json.dump(t, open(out, "w"), indent=2)
    print(json.dumps(t, indent=2))
