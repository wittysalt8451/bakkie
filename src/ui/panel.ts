import { h } from "../dom";
import type { Module, Tag } from "../types";
import { STATUS_LABEL } from "../types";
import { ioKnown, specsMissing, widthHP } from "../logic";
import { state } from "../state";
import { hideTip, showTip } from "./overlay";

/** Hoogte van een 3U-paneel in HP-eenheden (128,5 mm / 5,08 mm). */
export const PANEL_H = 25.3;

export const FINISHES: Record<string, { label: string; face: string; ink: string; dark: boolean }> = {
  black:    { label: "Zwart",     face: "linear-gradient(90deg,#141518,#25272c 45%,#1a1b1f)", ink: "#ecebe6", dark: true },
  graphite: { label: "Grafiet",   face: "linear-gradient(90deg,#33363d,#474b53 45%,#383b42)", ink: "#f1f0ec", dark: true },
  alu:      { label: "Aluminium", face: "linear-gradient(90deg,#aeb2b8,#e2e4e7 40%,#cdd0d4 70%,#b2b5ba)", ink: "#1d1f23", dark: false },
  white:    { label: "Wit",       face: "linear-gradient(90deg,#d9d7cf,#f4f2ec 45%,#e4e2da)", ink: "#1d1f23", dark: false },
  red:      { label: "Rood",      face: "linear-gradient(90deg,#8e2a24,#b8392f 45%,#9a2f28)", ink: "#fbeee9", dark: true },
  orange:   { label: "Oranje",    face: "linear-gradient(90deg,#b5531f,#e0732f 45%,#c55e25)", ink: "#1e140c", dark: false },
  yellow:   { label: "Geel",      face: "linear-gradient(90deg,#c99d22,#ecc44b 45%,#d6aa30)", ink: "#1f1a0a", dark: false },
  green:    { label: "Groen",     face: "linear-gradient(90deg,#2d5a2b,#417d3d 45%,#336532)", ink: "#eef6ec", dark: true },
  teal:     { label: "Petrol",    face: "linear-gradient(90deg,#14504d,#1f7671 45%,#185d5a)", ink: "#e8f6f4", dark: true },
  blue:     { label: "Blauw",     face: "linear-gradient(90deg,#1f427a,#2f60aa 45%,#244c8a)", ink: "#eaf0fa", dark: true },
  purple:   { label: "Paars",     face: "linear-gradient(90deg,#43296f,#61419e 45%,#4c2f7e)", ink: "#f1ecfa", dark: true },
};

const DEFAULT_FINISHES = ["black", "alu", "black", "white", "graphite", "alu", "black"];

function hash(s: string): number {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return x >>> 0;
}
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standaard-afwerking: per merk gelijk, zodat een merk er herkenbaar uitziet. */
export const finishOf = (m: Module) =>
  FINISHES[m.panel ?? ""] ? m.panel! : DEFAULT_FINISHES[hash(m.brand || m.id) % DEFAULT_FINISHES.length];

// ---------- functiekleuren ----------
export const GROUP_COLORS = ["#f0c04a", "#ef7d4a", "#b48cf2", "#5aa9e6", "#57c785", "#a7adb5", "#e07ab8", "#4fd1c5", "#d4a373"];
export function groupColor(i: number) { return GROUP_COLORS[i % GROUP_COLORS.length]; }
export function tagColor(t: Tag): string {
  const i = state.data.tags.findIndex((g) => g.tags.includes(t));
  return i < 0 ? "#8d9099" : groupColor(i);
}

export function chip(t: Tag, opts: { on?: boolean; dim?: boolean; onclick?: (e: MouseEvent) => void; count?: number; title?: string; small?: boolean } = {}) {
  return h("span", {
    class: `chip ${opts.on ? "on" : ""} ${opts.dim ? "dim" : ""} ${opts.onclick ? "click" : ""} ${opts.small ? "sm" : ""}`,
    style: { "--c": tagColor(t) } as any,
    onclick: opts.onclick, title: opts.title,
  }, h("i"), t, opts.count !== undefined && h("b", {}, opts.count));
}

const DIGITAL = new Set(["sampler", "looper", "granular", "recorder", "slicer", "trigger-seq", "cv-seq", "programmable", "reverb", "delay", "pitch-shift"]);

export interface PanelOpts { badge?: string | number; selected?: boolean; tip?: boolean; dim?: boolean; glow?: boolean }

/** Tekent een module als eurorack-frontpaneel op schaal `u` px per HP. */
export function panel(m: Module, u: number, opts: PanelOpts = {}): HTMLElement {
  const hp = widthHP(m);
  const W = hp * u, H = PANEL_H * u;
  const fin = FINISHES[finishOf(m)];
  const r = rng(hash(m.id));
  const kids: HTMLElement[] = [];
  const at = (cls: string, x: number, y: number, w: number, hh: number, extra: Record<string, string> = {}) =>
    h("div", { class: cls, style: { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${hh}px`, ...extra } });

  // schroeven
  const sc = Math.max(4, 1.05 * u);
  const screwXs = hp >= 10 ? [1.5 * u, W - 1.5 * u] : [hp >= 3 ? 1.5 * u : W / 2];
  for (const sx of screwXs) for (const sy of [1.0 * u, H - 1.0 * u]) kids.push(at("scr", sx - sc / 2, sy - sc / 2, sc, sc));

  // naam: past hij niet op één regel, dan over twee regels
  const narrow = hp <= 5;
  const CW = 0.74; // gemiddelde letterbreedte (em) voor vette hoofdletters
  const avail = W - 1 * u;
  let nameBottom: number;
  if (narrow) {
    const hgt = 8.2 * u;
    const vfs = Math.max(6.5, Math.min(1.2 * u, W * 0.55, hgt / (m.name.length * CW)));
    kids.push(h("div", { class: "nm v", style: { left: "0", width: `${W}px`, top: `${2.3 * u}px`, height: `${hgt}px`, fontSize: `${vfs}px` } }, m.name));
    nameBottom = 10.5 * u;
  } else {
    let lines = [m.name];
    let fs = Math.min(1.35 * u, avail / (m.name.length * CW));
    const words = m.name.split(/\s+/);
    if (fs < 0.95 * u && words.length > 1) {
      // beste splitsing in twee regels
      let best = lines, bestLen = Infinity;
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
        const len = Math.max(a.length, b.length);
        if (len < bestLen) { bestLen = len; best = [a, b]; }
      }
      lines = best;
      fs = Math.min(1.2 * u, avail / (bestLen * CW));
    }
    fs = Math.max(6.5, fs);
    kids.push(h("div", { class: "nm", style: { left: `${0.5 * u}px`, width: `${avail}px`, top: `${2.1 * u}px`, fontSize: `${fs}px` } },
      lines.map((l, i) => [i ? h("br") : "", l])));
    nameBottom = 2.1 * u + lines.length * fs * 1.08;
  }

  // functiestreep
  const stripeY = Math.max(narrow ? 10.9 * u : 4.3 * u, nameBottom + 0.45 * u);
  const tags = m.tags.slice(0, 3);
  if (tags.length) {
    const sw = (W - 1.6 * u) / tags.length;
    tags.forEach((t, i) => kids.push(at("stripe", 0.8 * u + i * sw, stripeY, sw - (i < tags.length - 1 ? 1 : 0), Math.max(2, 0.28 * u), { background: tagColor(t) })));
  }

  let y0 = stripeY + 1.1 * u;
  const y1 = H - 3.3 * u;

  // display voor digitale modules
  const digital = !!m.firmware || m.tags.some((t) => DIGITAL.has(t));
  if (digital && hp >= 8) {
    const dh = Math.min(3.4 * u, W * 0.32);
    kids.push(at("disp", 1 * u, y0, W - 2 * u, dh));
    y0 += dh + 0.8 * u;
  }

  const span = y1 - y0;
  const yMid = y0 + span * (hp <= 4 ? 0.45 : 0.56);
  const innerW = W - 1.2 * u;

  // knoppen
  const kCols = Math.max(1, Math.min(7, Math.round(hp / 4)));
  const kCell = innerW / kCols;
  const kRows = Math.max(1, Math.min(4, Math.floor((yMid - y0) / (kCell * 0.95))));
  const kRowH = (yMid - y0) / kRows;
  const kd = Math.min(kCell * 0.74, kRowH * 0.82, 3.8 * u);
  for (let row = 0; row < kRows; row++) {
    for (let col = 0; col < kCols; col++) {
      const roll = r();
      const cx = 0.6 * u + kCell * (col + 0.5), cy = y0 + kRowH * (row + 0.5);
      if (roll < 0.08 && hp > 4) {
        kids.push(at("sw", cx - kd * 0.18, cy - kd * 0.32, kd * 0.36, kd * 0.64));
      } else if (roll < 0.16 && digital) {
        kids.push(at("btn", cx - kd * 0.3, cy - kd * 0.3, kd * 0.6, kd * 0.6));
      } else {
        const d = roll < 0.42 && kRows > 1 ? kd * 0.62 : kd;
        const k = at("knob", cx - d / 2, cy - d / 2, d, d, { "--rot": `${Math.round(-140 + r() * 280)}deg` });
        if (row === 0 && col === 0 && kd > 2.4 * u) k.classList.add("big");
        kids.push(k);
      }
    }
  }

  // jacks
  type J = "in" | "audio" | "cv" | "gate";
  let jacks: J[];
  if (ioKnown(m)) {
    const io = m.io;
    jacks = [
      ...Array(io.audioIn + io.cvIn + io.gateIn).fill("in"),
      ...Array(io.gateOut).fill("gate"), ...Array(io.cvOut).fill("cv"), ...Array(io.audioOut).fill("audio"),
    ];
  } else {
    jacks = Array(Math.max(2, Math.min(18, Math.round(hp * 0.75 + r() * 2)))).fill("in");
  }
  const jCols = Math.max(1, Math.min(8, Math.floor(hp / 2.5)));
  const jCell = innerW / jCols;
  const maxRows = Math.max(1, Math.floor((y1 - yMid) / Math.max(jCell * 0.95, 2.2 * u)));
  jacks = jacks.slice(0, jCols * maxRows);
  const jRows = Math.max(1, Math.ceil(jacks.length / jCols));
  const jRowH = (y1 - yMid) / Math.max(jRows, 2);
  const jd = Math.min(jCell * 0.6, jRowH * 0.7, 1.9 * u);
  jacks.forEach((j, i) => {
    const row = Math.floor(i / jCols), col = i % jCols;
    const inRow = Math.min(jCols, jacks.length - row * jCols);
    const offset = (jCols - inRow) * jCell / 2;
    const cx = 0.6 * u + offset + jCell * (col + 0.5);
    const cy = y1 - jRowH * (jRows - row - 0.5);
    kids.push(at(`jack ${j === "in" ? "" : `out ${j}`}`, cx - jd / 2, cy - jd / 2, jd, jd));
  });

  // merk
  if (hp >= 6 && m.brand) {
    kids.push(h("div", { class: "br", style: { left: `${0.5 * u}px`, width: `${W - 1 * u}px`, top: `${H - 2.55 * u}px`, fontSize: `${Math.max(6, 0.8 * u)}px` } }, m.brand));
  }

  const el = h("div", {
    class: [
      "mod", fin.dark ? "dark" : "light", m.status === "wishlist" ? "wish" : "",
      opts.selected ? "sel" : "", opts.dim ? "dim" : "", opts.glow ? "glow" : "", specsMissing(m) ? "nospec" : "",
    ].join(" "),
    style: { width: `${W}px`, height: `${H}px`, background: fin.face, color: fin.ink, "--u": `${u}px` } as any,
    dataset: { id: m.id },
  }, kids,
    m.status !== "owned" && h("div", { class: `ribbon ${m.status}`, style: { width: `${Math.max(10, 2.4 * u)}px`, height: `${Math.max(10, 2.4 * u)}px` } }),
    specsMissing(m) && h("div", { class: "q" }, "? HP"),
    opts.badge !== undefined && opts.badge !== "" && h("div", { class: "badge" }, opts.badge),
  );
  if (opts.tip !== false) {
    el.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && !document.body.classList.contains("dragging")) showTip(el, tipCard(m)); });
    el.addEventListener("pointerleave", hideTip);
    el.addEventListener("pointerdown", hideTip);
  }
  return el;
}

export function tipCard(m: Module) {
  const mA = (n: number | undefined) => (n ? `${n}` : "0");
  return h("div", { class: "tipcard" },
    h("div", { class: "t1" }, m.name),
    h("div", { class: "t2" }, [m.brand, m.firmware && `fw ${m.firmware}`].filter(Boolean).join(" · ")),
    h("div", { class: "specs" },
      h("div", {}, h("b", {}, m.hp || "?"), h("span", {}, "HP")),
      h("div", {}, h("b", {}, m.hp ? mA(m.power.p12) : "?"), h("span", {}, "+12 mA")),
      h("div", {}, h("b", {}, m.hp ? mA(m.power.m12) : "?"), h("span", {}, "−12 mA")),
    ),
    h("div", { class: "chips" }, m.tags.map((t) => chip(t, { small: true }))),
    h("div", { class: "t3" }, STATUS_LABEL[m.status]),
  );
}

/** Lege sleuf ter grootte van een paneel. */
export function emptySlot(hp: number, u: number, label: string) {
  return h("div", { class: "slot-empty", style: { width: `${hp * u}px`, height: `${PANEL_H * u}px` } },
    h("span", {}, label));
}
