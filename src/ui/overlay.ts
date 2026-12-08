import { h, icon } from "../dom";
import { undo } from "../state";

// ---------- toast ----------
let toastTimer = 0;
export function toast(msg: string, opts: { undo?: boolean; tone?: "info" | "warn" } = {}) {
  document.querySelector(".toast")?.remove();
  clearTimeout(toastTimer);
  const el = h("div", { class: `toast ${opts.tone ?? "info"}`, role: "status" },
    h("span", {}, msg),
    opts.undo && h("button", { class: "btn ghost sm", onclick: () => { el.remove(); doUndo(); } }, icon("undo"), "Ongedaan maken"));
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add("in"));
  toastTimer = window.setTimeout(() => { el.classList.remove("in"); setTimeout(() => el.remove(), 250); }, opts.undo ? 6000 : 3000);
}

export function doUndo() {
  const label = undo();
  toast(label ? `Ongedaan: ${label}` : "Niets om ongedaan te maken");
}

// ---------- popover ----------
let openPop: { el: HTMLElement; close: () => void } | null = null;

export function closePopover() { openPop?.close(); }

/** Zwevend paneel onder `anchor`. Sluit bij klik buiten, Escape of `close()`. */
export function popover(anchor: Element, content: HTMLElement, opts: { width?: number; onClose?: () => void } = {}) {
  closePopover();
  const el = h("div", { class: "popover", style: opts.width ? { width: `${opts.width}px` } : {} }, content);
  document.body.append(el);
  const r = anchor.getBoundingClientRect();
  const w = el.offsetWidth, hgt = el.offsetHeight;
  let left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
  let top = r.bottom + 6;
  if (top + hgt > window.innerHeight - 8) top = Math.max(8, r.top - hgt - 6);
  Object.assign(el.style, { left: `${left}px`, top: `${top}px` });
  requestAnimationFrame(() => el.classList.add("in"));
  const onDown = (e: PointerEvent) => { if (!el.contains(e.target as Node) && !anchor.contains(e.target as Node)) close(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
  const close = () => {
    el.remove();
    document.removeEventListener("pointerdown", onDown, true);
    document.removeEventListener("keydown", onKey);
    if (openPop?.el === el) openPop = null;
    opts.onClose?.();
  };
  setTimeout(() => {
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
  });
  openPop = { el, close };
  (el.querySelector("input,button") as HTMLElement | null)?.focus();
  return close;
}

// ---------- tooltip voor modules ----------
let tip: HTMLElement | null = null;
export function showTip(anchor: Element, content: HTMLElement) {
  hideTip();
  tip = h("div", { class: "tip" }, content);
  document.body.append(tip);
  const r = anchor.getBoundingClientRect();
  const w = tip.offsetWidth, hgt = tip.offsetHeight;
  let left = r.right + 10;
  if (left + w > window.innerWidth - 8) left = r.left - w - 10;
  if (left < 8) left = Math.min(window.innerWidth - w - 8, Math.max(8, r.left));
  const top = Math.min(Math.max(8, r.top), window.innerHeight - hgt - 8);
  Object.assign(tip.style, { left: `${left}px`, top: `${top}px` });
}
export function hideTip() { tip?.remove(); tip = null; }
