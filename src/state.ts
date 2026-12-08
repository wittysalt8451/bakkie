import type { Collection, Data } from "./types";
import { save, ALL_KEYS } from "./store";

export type View = "modules" | "chains" | "cases" | "functions";

export const state = {
  data: undefined as unknown as Data,
  view: "modules" as View,
};

let renderFn: () => void = () => {};
export const onRender = (f: () => void) => (renderFn = f);
export const rerender = () => renderFn();

// ---------- undo ----------
const undoStack: { snap: Data; label: string }[] = [];
let lastSnap: Data;
export const initHistory = () => (lastSnap = structuredClone(state.data));
export const canUndo = () => undoStack.length > 0;

/** Na elke wijziging: vorige toestand op de undo-stapel, opslaan, opnieuw tekenen. */
export function commit(label: string, ...keys: Collection[]) {
  undoStack.push({ snap: lastSnap, label });
  if (undoStack.length > 100) undoStack.shift();
  lastSnap = structuredClone(state.data);
  (keys.length ? keys : ALL_KEYS).forEach((k) => save(state.data, k));
  rerender();
}

export function undo(): string | null {
  const prev = undoStack.pop();
  if (!prev) return null;
  state.data = prev.snap;
  lastSnap = structuredClone(state.data);
  ALL_KEYS.forEach((k) => save(state.data, k));
  rerender();
  return prev.label;
}

/** Vervangt alle data (import) als één ongedaan te maken stap. */
export function replaceAll(d: Data, label: string) {
  undoStack.push({ snap: lastSnap, label });
  state.data = d;
  lastSnap = structuredClone(d);
  ALL_KEYS.forEach((k) => save(state.data, k));
  rerender();
}
