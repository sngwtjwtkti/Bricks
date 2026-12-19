/**
 * Where everything comes from: the supplier directory and, for every electronic part in the module
 * library, who we buy it from and what it costs at each stage of the company.
 *
 * Prices were read on the supplier pages on Dec 18 2026 where a source is given ("seen"); everything
 * marked "estimate" is our own working number until a quote comes back. Nothing here places an order:
 * purchase orders are drafts that a person sends by hand once Dave says yes.
 *
 * Cost stages (see docs in /admin/ops/costs):
 *  - v0:   today's prototype, single units at shop prices (the numbers in src/lib/life/catalog.ts).
 *  - carrier: ~100 kits a month. Our own Wishbrick Core board (hardware/core-board: ESP32-S3 module,
 *          nine plugs, speaker amplifier, USB-C) assembled by JLCPCB in runs of 100, in place of a XIAO;
 *          the breadboard and jumper wires go away.
 *  - core: ~1,000 kits a month. The same Core board in runs of 1,000, bulk servos from an OEM.
 */
import { ELEC, type ElecId } from "../life/catalog";

export type SupplierKind = "bricks" | "electronics" | "pcb" | "motors" | "battery" | "packaging" | "print" | "fulfilment";

export interface SupplierInfo {
  id: string;
  name: string;
  kind: SupplierKind;
  what: string;
  region: "CN" | "US" | "EU" | "UK" | "IL" | "global";
  moq: string;
  lead: string;
  price: string;
  source?: string; // page the price was read on
  seen?: string; // date read
  how: string; // how we order (all by hand until Dave says yes)
  stage: "now" | "100/mo" | "1000/mo" | "backup";
}

const SEEN = "2026-12-18";

export const SUPPLIERS_DIR: SupplierInfo[] = [
  // bricks
  { id: "buymebricks", name: "BuyMeBricks (dropship partner API)", kind: "bricks", what: "Picks, bags and ships the exact parts of a kit from a parts list, under our brand", region: "global", moq: "None per order (partner programme)", lead: "Partner approval first, then about a week per order", price: "Quote after partner approval. Earlier plan: about $26-30 landed per 300-piece kit (estimate)", how: "Dave applies as a partner. Then the existing adapter in src/lib/suppliers/buymebricks.ts places orders.", stage: "now" },
  { id: "webrick", name: "Webrick", kind: "bricks", what: "Compatible parts by the piece; uploads a BrickLink XML or Rebrickable CSV parts list", region: "CN", moq: "No minimum listed", lead: "Ships in 3 working days by air, 7-20 days delivery", price: "Per-piece price shown in cart only (not public)", source: "https://webrick.com/lego-moc.html", seen: SEEN, how: "Download the order's BrickLink XML from admin, upload to Webrick's parts matcher, pay by hand.", stage: "now" },
  { id: "gobricks", name: "Gobricks (GDS parts, Shantou Golds Precision)", kind: "bricks", what: "The largest compatible-parts maker; sold through resellers and its Alibaba store; CSV part lists accepted", region: "CN", moq: "Resellers: none. Factory: by the bag/kg", lead: "2-3 weeks by air", price: "Small common parts about $0.01 each (resellers); factory price by quote", source: "https://notebook.zoeblade.com/Gobricks.html", seen: SEEN, how: "Monthly bulk buy of the 200 most used part/colour pairs into our own picking shelves.", stage: "100/mo" },
  { id: "cn-oem-bricks", name: "Shantou building-block OEM (via a sourcing agent)", kind: "bricks", what: "Bulk compatible bricks, colour boxes, bags and booklets packed at the factory", region: "CN", moq: "In-stock parts: dozens. Custom box and logo: ~2,000 sets. Packaging only: 500-1,000", lead: "Samples 7-10 days; production about 30 days; packaging 15-20 days", price: "Loose bricks about $10/kg by container; samples about $150 + $300-400 design fee", source: "https://jingsourcing.com/p/building-blocks-from-china/", seen: SEEN, how: "Once 1,000 kits a month: buy the top part/colour pairs by the kg, sea freight to the 3PL.", stage: "1000/mo" },
  { id: "brickowl", name: "Brick Owl / BrickLink stores", kind: "bricks", what: "Genuine single parts from many sellers; good for rare parts and printed minifigure parts", region: "global", moq: "Per store", lead: "1-3 weeks", price: "2x4 brick new from about $0.01 each, but about $16 shipping per store", source: "https://www.brickowl.com/catalog/lego-brick-2-x-4-3001", seen: SEEN, how: "Only for parts no compatible maker has. Upload the wanted list by hand.", stage: "backup" },
  // electronics
  { id: "seeed", name: "Seeed Studio (XIAO ESP32S3)", kind: "electronics", what: "XIAO ESP32S3 boards, pre-soldered; tape-and-reel version for PCBA", region: "CN", moq: "1", lead: "1-2 weeks", price: "XIAO ESP32S3 about $7.49 (Seeed list price, estimate); DigiKey Canada CA$13.56 each, 4-week lead", source: "https://www.digikey.ca/en/products/detail/seeed-technology-co-ltd/102010634/26553885", seen: SEEN, how: "Buy by the 100 (Seeed volume quote) for the carrier stage.", stage: "now" },
  { id: "lcsc", name: "LCSC (JLCPCB's parts shop)", kind: "electronics", what: "ESP32-C3 modules, WS2812B LEDs, motor drivers, connectors, passives", region: "CN", moq: "Per part, often 5-50", lead: "Ships in 1-3 days, 5-10 days delivery", price: "ESP32-C3-MINI-1-N4 $2.09 each; WS2812B-2020 $0.0573 at 500+, $0.0468 at 2,500+", source: "https://www.lcsc.com/product-detail/C965555.html", seen: SEEN, how: "Parts go straight to JLCPCB assembly; spares ordered for repairs.", stage: "100/mo" },
  { id: "jlcpcb", name: "JLCPCB (boards + assembly)", kind: "pcb", what: "Makes and assembles the carrier board and later the Core board", region: "CN", moq: "5 boards", lead: "About 1 week build + shipping", price: "Standard assembly: $25.56 setup, $8.21 stencil, $0.0016 per joint, $1.53 per part reel loaded", source: "https://jlcpcb.com/help/article/pcb-assembly-price", seen: SEEN, how: "Upload Gerber, BOM and placement files; Dave pays.", stage: "100/mo" },
  { id: "geekservo", name: "Geekservo (brick-compatible servos)", kind: "motors", what: "Positional and continuous servos with brick cross-axle and studs", region: "CN", moq: "1 retail; trade accounts from $500 (Pimoroni)", lead: "1-3 weeks", price: "2 kg 360° servo $11.72 at RobotShop; trade prices after sign-up", source: "https://robotshop.com/products/geekservo-2kg-360-degrees-compatible-w-lego", seen: SEEN, how: "Now: retail. 100/mo: trade account or direct factory quote.", stage: "now" },
  { id: "oem-servo", name: "Shenzhen micro-servo OEM (Alibaba, our own brick housing)", kind: "motors", what: "9 g servos and N20 gear motors in a brick-compatible shell with our plug", region: "CN", moq: "Usually 500-1,000 per model", lead: "Samples 1-2 weeks, production 3-4 weeks", price: "About $2.50-3.50 per servo at 1,000 (estimate); N20 gear motors about $1.50-2 (estimate)", source: "https://www.alibaba.com/product-introduction/5v-n20-dc-geared-motor-encoder_60672157319.html", seen: SEEN, how: "Request samples with Dave's yes; check torque and noise before a run.", stage: "1000/mo" },
  { id: "lipo", name: "LiPo cell maker with UN38.3 and IEC 62133 papers", kind: "battery", what: "Flat 1-cell LiPo with protection circuit and JST plug", region: "CN", moq: "Usually 500-1,000", lead: "3-5 weeks", price: "502030 250 mAh: 100 for $119.29 (about $1.19 each) on eBay; maker price by quote", source: "https://www.ebay.de/itm/335624748771", seen: SEEN, how: "Buy only from a maker that sends UN38.3 test summary and MSDS (needed to ship).", stage: "100/mo" },
  // packaging and print
  { id: "packlane", name: "Packlane (printed mailer boxes)", kind: "packaging", what: "Printed shipping boxes that are also the gift box", region: "US", moq: "Self-serve under 2,000; bulk quote from 2,000", lead: "7-15 working days after proof", price: "Price shown in their builder; bulk by quote", source: "https://packlane.com/bulk-mailer-boxes", seen: SEEN, how: "Order the first 500 when the box art is final.", stage: "100/mo" },
  { id: "booklet-print", name: "Booklet printing (on demand)", kind: "print", what: "The build booklet for each custom kit, printed per order", region: "global", moq: "1", lead: "Same day on our own printer", price: "About $0.40-1.20 per colour booklet on an office laser (estimate)", how: "Print from the order's Booklet PDF at the packing bench.", stage: "now" },
  // fulfilment
  { id: "shipbob", name: "ShipBob (US/EU/UK, also Tel Aviv)", kind: "fulfilment", what: "Stores stock and packs orders; good for ready-made shop sets", region: "global", moq: "$275/month minimum, $975 setup", lead: "Onboarding about 2-4 weeks", price: "$0.30 per pick; storage $40-80 per pallet a month", source: "https://ecommerce-platforms.com/blog/ecommerce-fulfillment", seen: SEEN, how: "Only once shop sets sell 400+ a month. Custom kits stay on our own bench.", stage: "1000/mo" },
  { id: "shipmonk", name: "ShipMonk (US)", kind: "fulfilment", what: "3PL with kitting (bundles parts into a kit)", region: "US", moq: "$250/month minimum", lead: "About 2 weeks", price: "$2.50 first item, $0.50 each extra; $25 per pallet a month; receiving free", source: "https://ecommerce-platforms.com/blog/ecommerce-fulfillment", seen: SEEN, how: "Alternative to ShipBob for US.", stage: "1000/mo" },
  { id: "il-3pl", name: "Israeli 3PL (quote needed)", kind: "fulfilment", what: "Local warehouse for Israeli orders and returns", region: "IL", moq: "Varies", lead: "About 30 days to set up", price: "No public rates; a worked example: ILS 6 pick + 1.5 per extra unit + 3 packing per order (example only)", source: "https://racklify.com/encyclopedia/how-to-choose-a-3pl-in-israel-costs-checklist/", seen: SEEN, how: "Not needed while we pack ourselves.", stage: "backup" },
];

export interface ModuleCost {
  v0: number; // shop price today (catalog)
  carrier: number; // ~100 kits/month
  core: number; // ~1,000 kits/month with the Core board
  from: string; // supplier id
  note: string;
}

/**
 * Per-part cost at each stage, in USD. "carrier" and "core" are estimates built from the prices above;
 * the Core board line is the whole custom board (module, drivers, charger, plugs, assembly, case).
 */
export const MODULE_COSTS: Record<ElecId, ModuleCost> = {
  board: { v0: ELEC.board.usd, carrier: 7.68, core: 5.59, from: "jlcpcb", note: "Our own Wishbrick Core board (hardware/core-board), assembled by JLCPCB: $7.68 a board in runs of 100, $5.59 in runs of 1,000 (parts read on LCSC Dec 12-18 2026; bare board and shipping are estimates). ESP32-S3 module, 9 plugs, speaker amplifier, USB-C. Replaces the XIAO + carrier plan" },
  servo_cont: { v0: ELEC.servo_cont.usd, carrier: 8, core: 2.8, from: "geekservo", note: "Core: OEM 9 g servo in our brick shell" },
  gearmotor: { v0: ELEC.gearmotor.usd, carrier: 4, core: 1.6, from: "oem-servo", note: "Driver moves onto the Core board" },
  servo_pos: { v0: ELEC.servo_pos.usd, carrier: 8, core: 2.8, from: "geekservo", note: "Core: OEM 9 g servo in our brick shell" },
  linear_servo: { v0: ELEC.linear_servo.usd, carrier: 6, core: 3.5, from: "oem-servo", note: "" },
  solenoid: { v0: ELEC.solenoid.usd, carrier: 3.5, core: 1.2, from: "lcsc", note: "Switch transistor moves onto the board" },
  magnet: { v0: ELEC.magnet.usd, carrier: 4, core: 1.5, from: "lcsc", note: "" },
  led_strip: { v0: ELEC.led_strip.usd, carrier: 6, core: 4.5, from: "lcsc", note: "Core: our own flex strip of WS2812B-2020 at about $0.05 per LED" },
  led_ring: { v0: ELEC.led_ring.usd, carrier: 2, core: 0.9, from: "lcsc", note: "12 LEDs at $0.05 + small board" },
  led_matrix: { v0: ELEC.led_matrix.usd, carrier: 5, core: 4, from: "lcsc", note: "" },
  lamp: { v0: ELEC.lamp.usd, carrier: 0.2, core: 0.05, from: "lcsc", note: "" },
  speaker: { v0: ELEC.speaker.usd, carrier: 1, core: 0.6, from: "lcsc", note: "The Core board has the amplifier built in and plays sounds from its own memory: only a small speaker is needed (estimate)" },
  oled: { v0: ELEC.oled.usd, carrier: 2.5, core: 1.6, from: "lcsc", note: "" },
  mist: { v0: ELEC.mist.usd, carrier: 3, core: 1.5, from: "lcsc", note: "" },
  fan: { v0: ELEC.fan.usd, carrier: 1.5, core: 0.6, from: "lcsc", note: "" },
  rumble: { v0: ELEC.rumble.usd, carrier: 1, core: 0.25, from: "lcsc", note: "" },
  beam: { v0: ELEC.beam.usd, carrier: 1.5, core: 0.5, from: "lcsc", note: "" },
  button: { v0: ELEC.button.usd, carrier: 0.15, core: 0.05, from: "lcsc", note: "" },
  touch: { v0: ELEC.touch.usd, carrier: 0.15, core: 0.05, from: "lcsc", note: "" },
  tilt: { v0: ELEC.tilt.usd, carrier: 0.2, core: 0.08, from: "lcsc", note: "" },
  hall: { v0: ELEC.hall.usd, carrier: 0.4, core: 0.15, from: "lcsc", note: "" },
  light_sensor: { v0: ELEC.light_sensor.usd, carrier: 0.3, core: 0.1, from: "lcsc", note: "" },
  oid_camera: { v0: ELEC.oid_camera.usd, carrier: 4, core: 3, from: "lcsc", note: "Not in v0 firmware yet" },
  power_bank: { v0: ELEC.power_bank.usd, carrier: 2.4, core: 1.4, from: "lipo", note: "Replaced by a flat LiPo with protection (carrier: + small 5 V boost). XIAO charges it over USB-C" },
  wall_adapter: { v0: ELEC.wall_adapter.usd, carrier: 3.5, core: 2.5, from: "lcsc", note: "" },
  lipo: { v0: ELEC.lipo.usd, carrier: 2.4, core: 1.4, from: "lipo", note: "" },
  breadboard: { v0: ELEC.breadboard.usd, carrier: 0, core: 0, from: "jlcpcb", note: "Gone: the carrier board has the plugs" },
  jumpers: { v0: ELEC.jumpers.usd, carrier: 1, core: 0.6, from: "lcsc", note: "Becomes a few ready-made 3-pin leads" },
  usb_cable: { v0: ELEC.usb_cable.usd, carrier: 0.5, core: 0.3, from: "lcsc", note: "Carrier/core: one 4-way USB-C charging cable per kit, priced per part" },
  servo_ext: { v0: ELEC.servo_ext.usd, carrier: 0.2, core: 0.12, from: "lcsc", note: "" },
  turntable: { v0: ELEC.turntable.usd, carrier: 0.3, core: 0.1, from: "gobricks", note: "" },
  track_loop: { v0: ELEC.track_loop.usd, carrier: 6, core: 3, from: "gobricks", note: "" },
  // added by the engine thread with the wiring plan (Dec 18): small parts every board needs
  capacitor: { v0: ELEC.capacitor.usd, carrier: 0.05, core: 0.02, from: "lcsc", note: "Moves onto the carrier/core board" },
  diode: { v0: ELEC.diode.usd, carrier: 0.02, core: 0.01, from: "lcsc", note: "Replaced by a level shifter on the board" },
  resistor: { v0: ELEC.resistor.usd, carrier: 0.01, core: 0.005, from: "lcsc", note: "Moves onto the board" },
  mosfet: { v0: ELEC.mosfet.usd, carrier: 0.15, core: 0.05, from: "lcsc", note: "Moves onto the board" },
  wheels: { v0: ELEC.wheels.usd, carrier: 1, core: 0.6, from: "gobricks", note: "" },
};

export const supplierName = (id: string) => SUPPLIERS_DIR.find((s) => s.id === id)?.name ?? id;
