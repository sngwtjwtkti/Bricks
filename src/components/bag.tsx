"use client";
/**
 * The bag lives on this device (localStorage), so shoppers can collect sets, characters, their own
 * figures and gift cards without signing in. Prices are always looked up again on the server.
 */
import { useSyncExternalStore } from "react";
import type { FigureSpec } from "@/lib/figure";

export type BagLine =
  | { key: string; kind: "set"; slug: string; qty: number; alive?: boolean }
  | { key: string; kind: "character"; id: string; qty: number }
  | { key: string; kind: "figure"; spec: FigureSpec; qty: number }
  | { key: string; kind: "design"; id: string; title: string; qty: number; alive?: boolean }
  | { key: string; kind: "gift"; cents: number; style: string; to: string; from: string; message: string; email: string; qty: number };

type NewLine = BagLine extends infer L ? (L extends BagLine ? Omit<L, "key" | "qty"> & { qty?: number } : never) : never;

const KEY = "wb:bag:v1";
const EVENT = "wb:bag";
export const MAX_LINES = 10;
const EMPTY: BagLine[] = [];
let cacheRaw: string | null = null;
let cacheVal: BagLine[] = EMPTY;

function read(): BagLine[] {
  try {
    const raw = localStorage.getItem(KEY) ?? "[]";
    if (raw !== cacheRaw) {
      cacheRaw = raw;
      const v = JSON.parse(raw);
      cacheVal = Array.isArray(v) ? v : EMPTY;
    }
    return cacheVal;
  } catch {
    return EMPTY;
  }
}

function write(lines: BagLine[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    /* storage blocked */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const on = (e: Event) => (e.type !== "storage" || (e as StorageEvent).key === KEY) && cb();
  window.addEventListener(EVENT, on);
  window.addEventListener("storage", on);
  return () => {
    window.removeEventListener(EVENT, on);
    window.removeEventListener("storage", on);
  };
}

export function useBag(): BagLine[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export const bagCount = (lines: BagLine[]) => lines.reduce((n, l) => n + l.qty, 0);

const aliveOf = (l: BagLine | NewLine) => ("alive" in l && !!l.alive);
const sameItem = (a: BagLine, b: NewLine) =>
  a.kind === b.kind &&
  aliveOf(a) === aliveOf(b) &&
  ((a.kind === "set" && b.kind === "set" && a.slug === b.slug) || (a.kind === "character" && b.kind === "character" && a.id === b.id) || (a.kind === "design" && b.kind === "design" && a.id === b.id));

/** Adds an item; the same set, character or design again raises its count. Returns false when the bag is full. */
export function addToBag(item: NewLine): boolean {
  const lines = read();
  const found = lines.find((l) => sameItem(l, item));
  if (found) {
    write(lines.map((l) => (l === found ? { ...l, qty: Math.min(5, l.qty + (item.qty ?? 1)) } : l)));
  } else {
    if (lines.length >= MAX_LINES) return false;
    write([...lines, { ...item, qty: item.qty ?? 1, key: Math.random().toString(36).slice(2, 10) } as BagLine]);
  }
  openBag();
  return true;
}

const OPEN = "wb:bag:open";
/** Opens the bag as a bottom sheet over the current page. */
export function openBag() {
  window.dispatchEvent(new Event(OPEN));
}
export function onOpenBag(cb: () => void) {
  window.addEventListener(OPEN, cb);
  return () => window.removeEventListener(OPEN, cb);
}

export function setQty(key: string, qty: number) {
  const lines = read();
  write(qty <= 0 ? lines.filter((l) => l.key !== key) : lines.map((l) => (l.key === key ? { ...l, qty: Math.min(5, qty) } : l)));
}

/** Turns the "Make it alive" electronics on or off for a set or design in the bag. */
export function setAlive(key: string, alive: boolean) {
  write(read().map((l) => (l.key === key && (l.kind === "set" || l.kind === "design") ? { ...l, alive } : l)));
}

export function clearBag(keys?: string[]) {
  write(keys ? read().filter((l) => !keys.includes(l.key)) : []);
}
