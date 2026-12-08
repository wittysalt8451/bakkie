/**
 * Slepen met pointer events: werkt met muis, pen en touch (touch: even vasthouden).
 * Bronnen registreren met `draggable`, doelen met `dropZone`.
 */
export type From =
  | { type: "step"; chainId: string; index: number }
  | { type: "rack"; caseId: string }
  | { type: "shelf" };

export type Payload =
  | { kind: "module"; moduleId: string; from: From }
  | { kind: "step"; chainId: string; index: number }
  | { kind: "tag"; tag: string; group: string | null };

export interface DragInfo {
  payload: Payload;
  x: number; y: number;
  /** Waar het element vastgepakt is, als fractie van breedte/hoogte (0..1). */
  fx: number; fy: number;
  src: HTMLElement;
}

export interface DropZone {
  accepts(p: Payload): boolean;
  /** Mag "hide" teruggeven: dan verbergt de zwevende kopie (zone toont eigen voorbeeld). */
  over?(info: DragInfo, el: HTMLElement): void | "hide";
  leave?(el: HTMLElement): void;
  drop(info: DragInfo, el: HTMLElement): void;
}

const zones = new WeakMap<Element, DropZone>();
export function dropZone<T extends HTMLElement>(el: T, z: DropZone): T {
  zones.set(el, z);
  el.dataset.drop = "";
  return el;
}

let active: {
  info: DragInfo; ghost: HTMLElement; target: HTMLElement | null; raf: number;
  gw: number; gh: number;
} | null = null;
export const isDragging = () => !!active;

const NO_DRAG = "input,textarea,select,button,a,[data-nodrag]";

export function draggable(el: HTMLElement, payload: () => Payload, opts: { handle?: string; ghost?: () => HTMLElement } = {}) {
  el.classList.add("draggable");
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || active) return;
    const t = e.target as HTMLElement;
    if (t.closest(NO_DRAG) && t.closest(NO_DRAG) !== el) return;
    if (opts.handle && !t.closest(opts.handle)) return;
    e.stopPropagation();
    const sx = e.clientX, sy = e.clientY, pid = e.pointerId;
    const touch = e.pointerType !== "mouse";
    let started = false;
    let holdTimer = 0;
    const begin = (x: number, y: number) => {
      started = true;
      start(el, payload(), x, y, sx, sy, opts.ghost);
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      if (!started) {
        const dist = Math.hypot(ev.clientX - sx, ev.clientY - sy);
        if (touch) { if (dist > 10) cleanup(); return; }
        if (dist > 4) begin(ev.clientX, ev.clientY);
        return;
      }
      update(ev.clientX, ev.clientY);
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      if (started) finish(true);
      cleanup();
    };
    const cancel = () => { if (started) finish(false); cleanup(); };
    const cleanup = () => {
      clearTimeout(holdTimer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
    if (touch) holdTimer = window.setTimeout(() => begin(sx, sy), 260);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  });
}

function start(src: HTMLElement, payload: Payload, x: number, y: number, sx: number, sy: number, mk?: () => HTMLElement) {
  const r = src.getBoundingClientRect();
  const ghost = mk ? mk() : (src.cloneNode(true) as HTMLElement);
  ghost.classList.add("drag-ghost");
  document.body.append(ghost);
  const gw = mk ? ghost.offsetWidth : r.width, gh = mk ? ghost.offsetHeight : r.height;
  Object.assign(ghost.style, { width: `${gw}px`, height: `${gh}px` });
  const info: DragInfo = {
    payload, x, y, src,
    fx: Math.min(1, Math.max(0, (sx - r.left) / r.width)),
    fy: Math.min(1, Math.max(0, (sy - r.top) / r.height)),
  };
  active = { info, ghost, target: null, raf: 0, gw, gh };
  src.classList.add("drag-src");
  document.body.classList.add("dragging", `dragging-${payload.kind}`);
  document.querySelectorAll<HTMLElement>("[data-drop]").forEach((z) => {
    if (zones.get(z)?.accepts(payload)) z.classList.add("drop-ok");
  });
  navigator.vibrate?.(8);
  update(x, y);
  autoScroll();
}

function zoneAt(x: number, y: number): HTMLElement | null {
  let el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop]") ?? null;
  while (el) {
    if (zones.get(el)?.accepts(active!.info.payload)) return el;
    el = el.parentElement?.closest<HTMLElement>("[data-drop]") ?? null;
  }
  return null;
}

function update(x: number, y: number) {
  if (!active) return;
  const a = active;
  a.info.x = x; a.info.y = y;
  a.ghost.style.transform = `translate(${x - a.info.fx * a.gw}px, ${y - a.info.fy * a.gh}px) rotate(-1.5deg)`;
  const t = zoneAt(x, y);
  if (t !== a.target) {
    if (a.target) { a.target.classList.remove("drop-hover"); zones.get(a.target)?.leave?.(a.target); }
    a.target = t;
    t?.classList.add("drop-hover");
  }
  const res = t ? zones.get(t)?.over?.(a.info, t) : undefined;
  a.ghost.classList.toggle("hidden", res === "hide");
}

function finish(commit: boolean) {
  if (!active) return;
  const a = active;
  active = null;
  cancelAnimationFrame(a.raf);
  a.ghost.remove();
  a.info.src.classList.remove("drag-src");
  document.body.classList.remove("dragging", "dragging-module", "dragging-step", "dragging-tag");
  document.querySelectorAll(".drop-ok,.drop-hover").forEach((z) => z.classList.remove("drop-ok", "drop-hover"));
  if (a.target) {
    const z = zones.get(a.target);
    z?.leave?.(a.target);
    if (commit) z?.drop(a.info, a.target);
  }
  // klik na het loslaten niet doorlaten
  const block = (e: Event) => { e.stopPropagation(); e.preventDefault(); };
  window.addEventListener("click", block, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", block, { capture: true }), 0);
}

/** Scrollt mee als je bij de rand van een scrollbaar vak of het venster komt. */
function autoScroll() {
  if (!active) return;
  const { x, y } = active.info;
  const edge = 48, speed = 14;
  const under = document.elementFromPoint(x, y);
  const strip = under?.closest<HTMLElement>(".hscroll");
  if (strip) {
    const r = strip.getBoundingClientRect();
    if (x < r.left + edge) strip.scrollLeft -= speed;
    else if (x > r.right - edge) strip.scrollLeft += speed;
  }
  if (y < edge) window.scrollBy(0, -speed);
  else if (y > window.innerHeight - edge) window.scrollBy(0, speed);
  active.raf = requestAnimationFrame(autoScroll);
}

window.addEventListener("keydown", (e) => { if (e.key === "Escape" && active) finish(false); });
document.addEventListener("touchmove", (e) => { if (active) e.preventDefault(); }, { passive: false });
