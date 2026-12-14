import { demoMode } from "../config";
import { memoryStore } from "./memory";
import { supabaseStore } from "./supabase";
import type { Store } from "./types";

let store: Store | null = null;
export function getStore(): Store {
  if (!store) store = demoMode() ? memoryStore() : supabaseStore();
  return store;
}
export type * from "./types";
