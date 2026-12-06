"use client";

/** Jars created in this browser, so the saver can get back to them. Per-browser convenience only. */
export type SavedJar = { id: string; label: string; ensName: string; createdAt: number };
const KEY = "goaljar.jars";

export function savedJars(): SavedJar[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function rememberJar(j: SavedJar) {
  try {
    localStorage.setItem(KEY, JSON.stringify([j, ...savedJars().filter((x) => x.id !== j.id)].slice(0, 20)));
  } catch {}
}
