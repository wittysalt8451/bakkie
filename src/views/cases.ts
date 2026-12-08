import { h, icon, starIcon } from "../dom";
import type { Case, Module } from "../types";
import { autoPlace, candidates, fits, gaps, place, summarizeCase, uniqueId, unplace, widthHP, byStatusThenName } from "../logic";
import { commit, rerender, state } from "../state";
import { panel, PANEL_H, tagColor } from "../ui/panel";
import { draggable, dropZone, type DragInfo, type Payload } from "../ui/drag";
import { toast } from "../ui/overlay";

let caseId: string | null = null;
let libQ = "";
let showLib = false;

const mod = (id: string) => state.data.modules.find((m) => m.id === id);

export function viewCases(): HTMLElement {
  const D = state.data;
  const cs = D.cases.find((c) => c.id === caseId) ?? D.cases[0];
  caseId = cs?.id ?? null;
  return h("div", { class: "cases-view" },
    h("div", { class: "case-tabs" },
      D.cases.map((c) => h("button", { class: `ctab ${c.id === caseId ? "on" : ""}`, onclick: () => { caseId = c.id; rerender(); } }, c.name)),
      h("button", { class: "ctab add", onclick: newCase }, icon("plus"), "Nieuwe case"),
    ),
    cs ? caseEditor(cs) : h("section", { class: "empty" },
      h("div", { class: "empty-t" }, "Nog geen cases"),
      h("p", { class: "hint" }, "Maak een case, kies welke chains erin moeten en sleep de modules op hun plek."),
      h("button", { class: "btn primary", onclick: newCase }, icon("plus"), "Nieuwe case")),
  );
}

function newCase() {
  const name = `Case ${state.data.cases.length + 1}`;
  const c: Case = { id: uniqueId(name, state.data.cases.map((x) => x.id)), name, hp: 84, rows: 2, power: { p12: 0, m12: 0 }, chainIds: [], layout: [] };
  state.data.cases.push(c);
  caseId = c.id;
  commit("Case aangemaakt", "cases");
  requestAnimationFrame(() => { const t = document.querySelector<HTMLInputElement>(".case-title"); t?.focus(); t?.select(); });
}

/** Schaal zodat de case in de beschikbare breedte past. */
function rackScale(cs: Case) {
  const avail = Math.min(window.innerWidth, document.documentElement.clientWidth) - 80;
  return Math.max(3.5, Math.min(11, Math.floor((avail / (cs.hp + 2)) * 4) / 4));
}

function caseEditor(cs: Case) {
  const D = state.data;
  const sum = summarizeCase(cs, D);
  const u = rackScale(cs);
  const num = (label: string, get: () => number, put: (n: number) => void, suffix: string) =>
    h("label", { class: "cfield" }, h("span", {}, label),
      h("input", { type: "number", min: 0, value: get(), onchange: (e: Event) => {
        put(Math.max(0, Number((e.target as HTMLInputElement).value) || 0));
        // modules die buiten de case vallen weer loslaten
        cs.layout = (cs.layout ?? []).filter((p) => { const m = mod(p.moduleId); return m && p.row < cs.rows && p.x + widthHP(m) <= cs.hp; });
        commit("Case aangepast", "cases");
      } }), h("em", {}, suffix));

  return h("section", { class: "case-main" },
    h("div", { class: "case-head" },
      h("input", { class: "case-title", value: cs.name, spellcheck: false,
        onchange: (e: Event) => { cs.name = (e.target as HTMLInputElement).value.trim() || "Naamloos"; commit("Naam gewijzigd", "cases"); },
        onkeydown: (e: KeyboardEvent) => e.key === "Enter" && (e.target as HTMLInputElement).blur() }),
      h("div", { class: "cfields" },
        num("Breedte", () => cs.hp, (n) => (cs.hp = Math.max(4, n)), "HP"),
        num("Rijen", () => cs.rows, (n) => (cs.rows = Math.max(1, Math.min(8, n))), "×"),
        num("Budget +12", () => cs.power.p12, (n) => (cs.power.p12 = n), "mA"),
        num("Budget −12", () => cs.power.m12, (n) => (cs.power.m12 = n), "mA")),
      h("button", { class: "icon-btn danger", title: "Case verwijderen", onclick: () => {
        D.cases = D.cases.filter((x) => x.id !== cs.id); caseId = null;
        commit(`Case “${cs.name}” verwijderd`, "cases");
        toast(`Case “${cs.name}” verwijderd`, { undo: true });
      } }, icon("trash")),
    ),
    h("div", { class: "meters" },
      meter("Ruimte", sum.hp, sum.capacity, "HP", sum.unknownSpecs.length ? `${sum.unknownSpecs.length} module(s) zonder HP` : ""),
      meter("+12 V", sum.p12, cs.power.p12, "mA"),
      meter("−12 V", sum.m12, cs.power.m12, "mA"),
      sum.p5 > 0 && meter("+5 V", sum.p5, 0, "mA"),
    ),
    rack(cs, u),
    h("div", { class: "case-bottom" },
      tray(cs, sum.unplaced.map((x) => x.module), u),
      chainsBox(cs),
    ),
    (sum.gaps.length > 0 || sum.missingIds.length > 0) && h("div", { class: "case-warn" },
      h("div", { class: "cw-t" }, icon("warn", 14), "Nog open in de gekozen chains"),
      h("ul", {}, sum.gaps.map((g) => {
        const c = candidates(D.modules, g.role);
        return h("li", {}, h("span", { class: "role-dot", style: { "--c": tagColor(g.role) } as any }, g.role), ` in ${g.chain}`,
          h("span", { class: "muted" }, c.length ? ` — mogelijk: ${c.map((m) => m.name).join(", ")}` : " — geen module in je library"));
      }), sum.missingIds.map((id) => h("li", { class: "muted" }, `onbekende module “${id}”`))),
    ),
    library(cs, u),
  );
}

function meter(label: string, used: number, budget: number, unit: string, note = "") {
  const pct = budget ? (used / budget) * 100 : 0;
  const level = !budget ? "none" : pct > 100 ? "over" : pct > 85 ? "tight" : "ok";
  return h("div", { class: `meter ${level}` },
    h("div", { class: "m-label" }, label),
    h("div", { class: "m-num" }, h("b", {}, used), budget ? h("span", {}, ` / ${budget} ${unit}`) : h("span", {}, ` ${unit}`)),
    h("div", { class: "m-bar" }, h("div", { style: { width: `${Math.min(100, pct)}%` } }), pct > 100 && h("div", { class: "m-over", style: { width: `${Math.min(100, pct - 100)}%` } })),
    h("div", { class: "m-sub" }, !budget ? (unit === "mA" && label !== "+5 V" ? "geen budget ingesteld" : "") : pct > 100 ? `${used - budget} ${unit} te veel` : `${budget - used} ${unit} vrij`, note && ` · ${note}`),
  );
}

// ---------- rack ----------
function rack(cs: Case, u: number) {
  const chainsOf = summarizeCase(cs, state.data).modules;
  const rows: HTMLElement[] = [];
  for (let r = 0; r < cs.rows; r++) {
    const row = h("div", { class: "rack-row", style: { width: `${cs.hp * u}px`, height: `${PANEL_H * u}px`, "--u": `${u}px` } as any },
      h("div", { class: "rail top" }), h("div", { class: "rail bottom" }));
    for (const p of (cs.layout ?? []).filter((x) => x.row === r)) {
      const m = mod(p.moduleId);
      if (!m) continue;
      const cm = chainsOf.find((x) => x.module.id === m.id);
      const n = cm?.chains.length ?? 0;
      const el = panel(m, u, { badge: n > 1 ? `${n}×` : n === 0 ? "los" : "" });
      el.classList.add("placed");
      el.style.left = `${p.x * u}px`;
      if (n > 1) el.title = `Gedeeld door: ${cm!.chains.join(", ")}`;
      el.append(h("button", { class: "rm", title: "Uit de case halen", onclick: (e: Event) => {
        e.stopPropagation();
        unplace(cs, m.id);
        commit(`${m.name} uit de case`, "cases");
      } }, icon("x", 10)));
      draggable(el, () => ({ kind: "module", moduleId: m.id, from: { type: "rack", caseId: cs.id } }));
      row.append(el);
    }
    rows.push(rowZone(cs, row, r, u));
  }
  return h("div", { class: "rack-wrap" },
    h("div", { class: "rack", style: { "--u": `${u}px` } as any },
      h("div", { class: "rack-ruler", style: { width: `${cs.hp * u}px` } },
        Array.from({ length: Math.floor(cs.hp / 10) + 1 }, (_, i) => h("span", { style: { left: `${i * 10 * u}px` } }, i * 10))),
      rows,
      h("div", { class: "rack-side l" }), h("div", { class: "rack-side r" }),
    ));
}

function rowZone(cs: Case, row: HTMLElement, r: number, u: number) {
  let preview: HTMLElement | null = null;
  let target: { x: number; ok: boolean } | null = null;
  const calc = (info: DragInfo, el: HTMLElement) => {
    const p = info.payload as Extract<Payload, { kind: "module" }>;
    const m = mod(p.moduleId)!;
    const w = widthHP(m);
    const rect = el.getBoundingClientRect();
    let x = Math.round((info.x - rect.left) / u - info.fx * w);
    x = Math.max(0, Math.min(cs.hp - w, x));
    if (fits(cs, state.data, m.id, r, x)) return { x, ok: true, w, m };
    // dichtstbijzijnde vrije plek binnen een paar HP
    for (let d = 1; d <= Math.max(4, Math.ceil(w / 2)); d++) {
      for (const xx of [x - d, x + d]) if (fits(cs, state.data, m.id, r, xx)) return { x: xx, ok: true, w, m };
    }
    return { x, ok: false, w, m };
  };
  return dropZone(row, {
    accepts: (p) => p.kind === "module",
    over: (info, el) => {
      const c = calc(info, el);
      target = c;
      if (!preview || preview.dataset.id !== c.m.id) {
        preview?.remove();
        preview = panel(c.m, u, { tip: false });
        preview.classList.add("preview-place");
        preview.dataset.id = c.m.id;
        el.append(preview);
      }
      preview.style.left = `${c.x * u}px`;
      preview.classList.toggle("bad", !c.ok);
      return "hide";
    },
    leave: () => { preview?.remove(); preview = null; },
    drop: (info) => {
      const p = info.payload as Extract<Payload, { kind: "module" }>;
      const m = mod(p.moduleId)!;
      if (!target?.ok) { toast(`${m.name} past hier niet`, { tone: "warn" }); return; }
      place(cs, m.id, r, target.x);
      commit(`${m.name} geplaatst`, "cases");
    },
  });
}

// ---------- nog te plaatsen ----------
function tray(cs: Case, mods: Module[], u: number) {
  const tu = Math.min(u, 6);
  const el = h("div", { class: "tray" },
    h("div", { class: "tray-head" },
      h("span", { class: "tray-t" }, "Nog te plaatsen", h("b", {}, mods.length)),
      mods.length > 0 && h("button", { class: "btn sm", onclick: () => {
        const left = autoPlace(cs, state.data, mods.map((m) => m.id));
        commit("Automatisch geplaatst", "cases");
        if (left.length) toast(`${left.length} module(s) passen niet meer`, { tone: "warn" });
      } }, icon("wand", 14), "Automatisch plaatsen")),
    h("div", { class: "tray-strip hscroll", dataset: { scroll: "tray" } },
      mods.length ? mods.sort(byStatusThenName).map((m) => {
        const p = panel(m, tu);
        draggable(p, () => ({ kind: "module", moduleId: m.id, from: { type: "shelf" } }));
        return p;
      }) : h("p", { class: "hint" }, cs.chainIds.length ? "Alles staat in de case." : "Kies hiernaast welke chains in deze case moeten.")),
  );
  return dropZone(el, {
    accepts: (p) => p.kind === "module" && p.from.type === "rack",
    drop: (info) => {
      const p = info.payload as Extract<Payload, { kind: "module" }>;
      unplace(cs, p.moduleId);
      commit(`${mod(p.moduleId)?.name} uit de case`, "cases");
    },
  });
}

function chainsBox(cs: Case) {
  const D = state.data;
  return h("div", { class: "case-chains" },
    h("div", { class: "tray-head" }, h("span", { class: "tray-t" }, "Chains in deze case")),
    D.chains.length ? h("div", { class: "cchips" }, D.chains.map((c) => {
      const on = cs.chainIds.includes(c.id);
      const g = gaps(c);
      return h("button", { class: `cchip ${on ? "on" : ""}`, onclick: () => {
        cs.chainIds = on ? cs.chainIds.filter((x) => x !== c.id) : [...cs.chainIds, c.id];
        commit(on ? `${c.name} uit case` : `${c.name} in case`, "cases");
      } },
        h("span", { class: "box" }, on ? "✓" : ""),
        c.favorite && h("span", { class: "fav" }, starIcon(true)),
        h("span", {}, c.name),
        h("span", { class: "cc-strip" }, c.steps.map((st) => h("i", { class: st.moduleId ? "" : "hole", style: { "--c": tagColor(st.role) } as any }))),
        g > 0 && h("span", { class: "cc-gap" }, `${g} leeg`));
    })) : h("p", { class: "hint" }, "Nog geen chains. Maak die eerst onder Chains."),
  );
}

// ---------- losse modules ----------
function library(cs: Case, u: number) {
  const inCase = new Set(summarizeCase(cs, state.data).modules.map((x) => x.module.id));
  const q = libQ.trim().toLowerCase();
  const mods = state.data.modules.filter((m) => !inCase.has(m.id) && (!q || `${m.name} ${m.brand} ${m.tags.join(" ")}`.toLowerCase().includes(q))).sort(byStatusThenName);
  const el = h("div", { class: `case-lib ${showLib ? "open" : ""}` },
    h("button", { class: "lib-toggle", onclick: () => { showLib = !showLib; rerender(); } },
      h("span", { class: `chev ${showLib ? "open" : ""}` }, icon("chevron", 14)),
      "Losse module toevoegen", h("span", { class: "hint" }, " — voeding, mults, utilities… sleep ze in de case")),
    showLib && h("div", { class: "lib-body" },
      h("label", { class: "search sm" }, icon("search"), h("input", { type: "search", placeholder: "zoek", value: libQ, oninput: (e: Event) => {
        libQ = (e.target as HTMLInputElement).value;
        const pos = (e.target as HTMLInputElement).selectionStart;
        rerender();
        const inp = document.querySelector<HTMLInputElement>(".case-lib input"); inp?.focus(); inp?.setSelectionRange(pos, pos);
      } })),
      h("div", { class: "tray-strip hscroll", dataset: { scroll: "lib" } },
        mods.map((m) => {
          const p = panel(m, Math.min(u, 5.5));
          draggable(p, () => ({ kind: "module", moduleId: m.id, from: { type: "shelf" } }));
          return p;
        }))),
  );
  return dropZone(el, {
    accepts: (p) => p.kind === "module" && p.from.type === "rack",
    drop: (info) => {
      const p = info.payload as Extract<Payload, { kind: "module" }>;
      unplace(cs, p.moduleId);
      commit(`${mod(p.moduleId)?.name} uit de case`, "cases");
    },
  });
}
