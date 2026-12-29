// @ts-nocheck
"use client";
// Event list shared by /Events, /Events/Add and /Events/Details.
// Swap these functions for API calls when the backend is ready.
import { useSyncExternalStore } from "react";

export const keyOf = (item) => item?.id ?? item?.number;

const LIST_KEY = "rz-list"; // the list after you add, edit or delete
const SEED_KEY = "rz-seed"; // the sample events from page.tsx
const LATE_KEY = "rz-late"; // set if a change was made before the samples loaded

const EMPTY = [];
let seed = null;
let list = null;
const listeners = new Set();

const load = (key) => {
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return null;
  }
};

const save = (key, value) => {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* no storage (server, or blocked): the list stays in memory */
  }
};

const read = () => {
  if (!list) list = load(LIST_KEY);
  if (list) return list;
  if (!seed) seed = load(SEED_KEY) || EMPTY;
  return seed;
};

export const seedEvents = (events) => {
  seed = events;
  save(SEED_KEY, events);

  /* "Create Event" was used first: add the samples after that new event */
  if (load(LATE_KEY)) {
    list = [...(load(LIST_KEY) || []), ...events];
    save(LIST_KEY, list);
    save(LATE_KEY, false);
  }
};

export const setEvents = (next) => {
  const current = read();
  if (!list && current === EMPTY) save(LATE_KEY, true);
  list = typeof next === "function" ? next(current) : next;
  save(LIST_KEY, list);
  listeners.forEach((fn) => fn());
};

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useEvents = () =>
  useSyncExternalStore(subscribe, read, () => EMPTY);

/* ids arrive from the URL as text, so compare as text */
export const findEvent = (events, id) =>
  id == null ? undefined : events.find((e) => String(keyOf(e)) === id);

export const detailsUrl = (key) =>
  `/Events/Details?id=${encodeURIComponent(key)}`;
