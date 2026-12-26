"use client";

import { useSyncExternalStore } from "react";

export type ClubRecord = {
  id: number;
  name: string;
  city: string;
  venue: string;
  capacity: number;
};

export const SAMPLE_CLUBS: ClubRecord[] = [
  { id: 1, name: "Thalaasa", city: "Goa", venue: "Vaddy, Siolim", capacity: 800 },
  { id: 2, name: "Belmarose", city: "Goa", venue: "Anjuna", capacity: 500 },
];

export const CLUBS_STORE_KEY = "rz-clubs";
export const CLUBS_CHANGED_EVENT = "rz-clubs-changed";

let cache: ClubRecord[] = SAMPLE_CLUBS;
let cacheRaw: string | null = null;

export function readClubs(): ClubRecord[] {
  if (typeof window === "undefined") return SAMPLE_CLUBS;
  try {
    const raw = window.localStorage.getItem(CLUBS_STORE_KEY);
    if (raw && raw !== cacheRaw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        cache = parsed as ClubRecord[];
        cacheRaw = raw;
      }
    }
  } catch {
    // storage blocked: keep in-memory cache
  }
  return cache;
}

export function saveClubs(next: ClubRecord[]): void {
  cache = next;
  cacheRaw = JSON.stringify(next);
  try {
    window.localStorage.setItem(CLUBS_STORE_KEY, cacheRaw);
  } catch {
    // storage blocked: keep change in memory
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CLUBS_CHANGED_EVENT));
  }
}

export function subscribeClubs(update: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CLUBS_CHANGED_EVENT, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(CLUBS_CHANGED_EVENT, update);
    window.removeEventListener("storage", update);
  };
}

export function useClubs(): ClubRecord[] {
  return useSyncExternalStore(subscribeClubs, readClubs, () => SAMPLE_CLUBS);
}

export function normalizeClubName(value?: string | null): string {
  const clean = (value ?? "").trim().toLowerCase();
  // Match common spelling variants ("Thalassa" / "Thalaasa")
  if (clean === "thalassa") return "thalaasa";
  return clean;
}

export function isAllClubs(value?: string | null): boolean {
  const norm = normalizeClubName(value);
  return !norm || norm === "all clubs" || norm === "all";
}

export function clubsMatch(a?: string | null, b?: string | null): boolean {
  return normalizeClubName(a) === normalizeClubName(b);
}
