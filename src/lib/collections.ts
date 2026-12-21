"use client";
/**
 * Sélections stockées localement dans le navigateur (localStorage), non synchronisées.
 * Ne contiennent que des identifiants de fiches publiques et un nom choisi par l'utilisateur.
 * Interface `CollectionStore` prévue pour un futur stockage authentifié (collections personnelles
 * ou collaboratives) sans changer les composants.
 */
import { useSyncExternalStore } from "react";

export interface Collection {
  id: string;
  name: string;
  items: string[]; // ids de fiches, dans l'ordre choisi
  createdAt: string;
  updatedAt: string;
}

const KEY = "aucl:collections:v1";
const EMPTY: Collection[] = [];
let cache: Collection[] | null = null;
const listeners = new Set<() => void>();

function read(): Collection[] {
  if (typeof window === "undefined") return EMPTY;
  if (cache) return cache;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(parsed) ? (parsed as Collection[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Collection[]) {
  cache = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      cache = null;
      listeners.forEach((l) => l());
    }
  });
}

const now = () => new Date().toISOString();
const uid = () => Math.random().toString(36).slice(2, 10);

export const collectionStore = {
  list: read,
  create(name: string, firstItem?: string): Collection {
    const c: Collection = {
      id: uid(),
      name: name.trim().slice(0, 80) || "Sélection sans titre",
      items: firstItem ? [firstItem] : [],
      createdAt: now(),
      updatedAt: now(),
    };
    write([...read(), c]);
    return c;
  },
  rename(id: string, name: string) {
    write(read().map((c) => (c.id === id ? { ...c, name: name.trim().slice(0, 80) || c.name, updatedAt: now() } : c)));
  },
  remove(id: string) {
    write(read().filter((c) => c.id !== id));
  },
  toggle(id: string, item: string) {
    write(
      read().map((c) =>
        c.id !== id
          ? c
          : {
              ...c,
              items: c.items.includes(item) ? c.items.filter((i) => i !== item) : [...c.items, item],
              updatedAt: now(),
            },
      ),
    );
  },
  addMany(id: string, items: string[]) {
    write(
      read().map((c) =>
        c.id !== id ? c : { ...c, items: [...c.items, ...items.filter((i) => !c.items.includes(i))], updatedAt: now() },
      ),
    );
  },
  move(id: string, item: string, delta: -1 | 1) {
    write(
      read().map((c) => {
        if (c.id !== id) return c;
        const i = c.items.indexOf(item);
        const j = i + delta;
        if (i < 0 || j < 0 || j >= c.items.length) return c;
        const items = [...c.items];
        [items[i], items[j]] = [items[j], items[i]];
        return { ...c, items, updatedAt: now() };
      }),
    );
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export function useCollections() {
  const collections = useSyncExternalStore(collectionStore.subscribe, read, () => EMPTY);
  return { collections, ...collectionStore };
}
