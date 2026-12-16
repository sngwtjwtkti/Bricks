/**
 * Ready-made figures anyone can order without a licence: characters from books and legends that are
 * in the public domain (drawn our own way, never copying a film or game version), and Wishbrick's own
 * characters. Licensed characters (superheroes, game and film characters, sports stars, clubs) are
 * never offered.
 */
import { DEFAULT_FIGURE, type FigureSpec } from "./figure";

type Preset = { id: string; group: "Public domain" | "Wishbrick originals"; blurb: string; spec: FigureSpec };

const f = (p: Partial<FigureSpec> & { name: string }): FigureSpec => ({ ...DEFAULT_FIGURE, source: "preset", ...p });

export const FIGURE_PRESETS: Preset[] = [
  { id: "detective", group: "Public domain", blurb: "The great detective from Conan Doyle's stories (1887).", spec: f({ name: "Sherlock Holmes", hair: "cap", hairColor: "dark tan", face: "determined", torso: "dark tan", print: "jacket", printColor: "reddish brown", legs: "dark brown", accessory: "lantern", cape: "dark tan" }) },
  { id: "watson", group: "Public domain", blurb: "The detective's loyal friend and doctor.", spec: f({ name: "Dr Watson", hair: "short", hairColor: "dark brown", beard: true, face: "calm", torso: "dark brown", print: "shirt and tie", printColor: "white", legs: "dark gray", accessory: "book" }) },
  { id: "count", group: "Public domain", blurb: "Bram Stoker's count from the 1897 novel, in our own style.", spec: f({ name: "Count Dracula", skin: "light nougat", hair: "short", hairColor: "black", face: "determined", torso: "black", print: "jacket", printColor: "dark red", legs: "black", cape: "black" }) },
  { id: "alice", group: "Public domain", blurb: "Lewis Carroll's Alice (1865), from the book's own pictures.", spec: f({ name: "Alice", hair: "long", hairColor: "yellow", face: "surprised", torso: "medium blue", print: "dress", printColor: "white", accessory: "book" }) },
  { id: "robin", group: "Public domain", blurb: "The outlaw of Sherwood from English legend.", spec: f({ name: "Robin Hood", hair: "beanie", hairColor: "green", face: "grin", torso: "green", print: "jacket", printColor: "dark brown", legs: "dark brown", accessory: "bow" }) },
  { id: "arthur", group: "Public domain", blurb: "The legendary king of Camelot.", spec: f({ name: "King Arthur", hair: "crown", hairColor: "pearl gold", beard: true, face: "determined", torso: "flat silver", print: "armour", printColor: "dark blue", legs: "light gray", accessory: "sword and shield", cape: "dark red" }) },
  { id: "merlin", group: "Public domain", blurb: "The wizard of the Arthurian legends.", spec: f({ name: "Merlin", hair: "wizard hat", hairColor: "dark blue", beard: true, face: "calm", torso: "dark blue", print: "star", printColor: "yellow", legs: "dark blue", accessory: "staff", cape: "dark purple" }) },
  { id: "santa", group: "Public domain", blurb: "The gift-giver from folklore.", spec: f({ name: "Santa", hair: "beanie", hairColor: "red", beard: true, face: "grin", torso: "red", print: "jacket", printColor: "white", legs: "red" }) },
  { id: "red-hood", group: "Public domain", blurb: "The girl in the red hood from the old fairy tale.", spec: f({ name: "Red Riding Hood", hair: "long", hairColor: "dark brown", face: "smile", torso: "white", print: "dress", printColor: "red", accessory: "lantern", cape: "red" }) },
  { id: "pinocchio", group: "Public domain", blurb: "Collodi's wooden puppet boy (1883), in our own style.", spec: f({ name: "Pinocchio", hair: "cap", hairColor: "red", face: "grin", torso: "yellow", print: "overalls", printColor: "red", legs: "red" }) },
  { id: "captain", group: "Public domain", blurb: "A captain in the style of Jules Verne's sea stories.", spec: f({ name: "The Captain", hair: "pirate hat", hairColor: "black", beard: true, face: "determined", torso: "dark blue", print: "jacket", printColor: "pearl gold", legs: "black", accessory: "sword" }) },
  { id: "athena", group: "Public domain", blurb: "The Greek goddess of wisdom from ancient myth.", spec: f({ name: "Athena", hair: "long", hairColor: "dark brown", face: "determined", torso: "white", print: "armour", printColor: "pearl gold", legs: "white", accessory: "spear", cape: "medium blue" }) },
  { id: "pip", group: "Wishbrick originals", blurb: "Wishbrick's builder, never without an idea.", spec: f({ name: "Pip the Builder", hair: "hard hat", hairColor: "yellow", face: "grin", torso: "orange", print: "overalls", printColor: "dark blue", legs: "dark blue" }) },
  { id: "nova", group: "Wishbrick originals", blurb: "Space explorer from the Wishbrick moon base.", spec: f({ name: "Nova", hair: "space helmet", hairColor: "trans clear", face: "smile", torso: "white", print: "star", printColor: "medium azure", legs: "white" }) },
  { id: "chef", group: "Wishbrick originals", blurb: "Runs the Wishbrick bakery.", spec: f({ name: "Chef Crumb", hair: "chef hat", hairColor: "white", face: "grin", torso: "white", print: "plain", printColor: "white", legs: "black", freckles: true }) },
  { id: "doc", group: "Wishbrick originals", blurb: "Inventor of the brick-o-matic.", spec: f({ name: "Doc Sprocket", hair: "spiky", hairColor: "white", glasses: true, face: "surprised", torso: "white", print: "lab coat", printColor: "light gray", legs: "dark gray", accessory: "book" }) },
];
