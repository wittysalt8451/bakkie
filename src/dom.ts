export type Attrs = Record<string, unknown>;
export type Child = Node | string | number | false | null | undefined | Child[];

function append(el: Element, c: Child) {
  if (Array.isArray(c)) c.forEach((x) => append(el, x));
  else if (c !== false && c !== null && c !== undefined) el.append(c instanceof Node ? c : String(c));
}

function setAttrs(el: Element, attrs: Attrs, svg = false) {
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false || v === null) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
    else if (k === "class") el.setAttribute("class", String(v));
    else if (k === "style" && typeof v === "object") {
      const st = (el as HTMLElement).style;
      for (const [sk, sv] of Object.entries(v as Record<string, string>)) {
        if (sv === undefined || sv === null) continue;
        sk.startsWith("--") ? st.setProperty(sk, String(sv)) : ((st as any)[sk] = sv);
      }
    }
    else if (k === "dataset" && typeof v === "object") Object.assign((el as HTMLElement).dataset, v);
    else if (!svg && k in el && typeof v !== "string") (el as any)[k] = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  setAttrs(el, attrs);
  kids.forEach((c) => append(el, c));
  return el;
}

export function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Child[]): SVGElementTagNameMap[K] {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  setAttrs(el, attrs, true);
  kids.forEach((c) => append(el, c));
  return el;
}

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) =>
  root.querySelector(sel) as T | null;

/** Kleine iconenset (lijnstijl, 16px). */
const ICONS: Record<string, string> = {
  plus: "M8 3v10M3 8h10",
  x: "M4 4l8 8M12 4l-8 8",
  star: "M8 2.2l1.8 3.7 4 .6-2.9 2.8.7 4L8 11.4 4.4 13.3l.7-4L2.2 6.5l4-.6z",
  undo: "M5 4L2 7l3 3M2.5 7H10a3.5 3.5 0 010 7H7",
  search: "M7 12A5 5 0 107 2a5 5 0 000 10zM10.6 10.6L14 14",
  grip: "M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01",
  copy: "M5 5V3h8v8h-2M3 5h8v8H3z",
  trash: "M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5",
  more: "M3.5 8h.01M8 8h.01M12.5 8h.01",
  wand: "M3 13l7-7M9 3v2M12 6h2M11.5 3.5l1-1M5 2v2M4 3H6",
  download: "M8 2v8M5 7l3 3 3-3M3 13h10",
  upload: "M8 11V3M5 6l3-3 3 3M3 13h10",
  gear: "M8 10a2 2 0 100-4 2 2 0 000 4zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4",
  edit: "M10.5 2.5l3 3L6 13H3v-3z",
  chevron: "M6 4l4 4-4 4",
  warn: "M8 2l6.5 11.5h-13zM8 6.5v3M8 11.5h.01",
  cable: "M3 3v4a5 5 0 0010 0V3",
};
export function icon(name: keyof typeof ICONS | string, size = 16): SVGSVGElement {
  return s("svg", { class: "ic", width: size, height: size, viewBox: "0 0 16 16", "aria-hidden": "true" },
    s("path", { d: ICONS[name] ?? "", fill: name === "star-fill" ? "currentColor" : "none" }));
}
export function starIcon(filled: boolean) {
  return s("svg", { class: "ic", width: 16, height: 16, viewBox: "0 0 16 16" },
    s("path", { d: ICONS.star, fill: filled ? "currentColor" : "none" }));
}
