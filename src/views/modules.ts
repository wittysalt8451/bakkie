import { h, icon } from "../dom";
import type { Module, Status } from "../types";
import { STATUSES, STATUS_LABEL } from "../types";
import { filterModules, parseTags, tagCounts, uniqueId, widthHP, type ModuleFilter } from "../logic";
import { commit, rerender, state } from "../state";
import { FINISHES, chip, groupColor, panel, PANEL_H } from "../ui/panel";
import { toast } from "../ui/overlay";

const f: ModuleFilter = { q: "", statuses: new Set(), tags: new Set(), missingSpecs: false };
let zoom = Number(localStorage.getItem("mp:zoom")) || (window.innerWidth < 700 ? 5.5 : 8);
let draft: { m: Module; isNew: boolean } | null = null;
let filtersOpen = false;

export function openModule(id: string | null) {
  if (id === null) { draft = null; return; }
  const m = state.data.modules.find((x) => x.id === id);
  if (m) draft = { m: structuredClone(m), isNew: false };
}

function newDraft(): Module {
  return {
    id: "", name: "", brand: "", hp: 8, power: { p12: 0, m12: 0 }, status: "owned", tags: [...f.tags],
    io: { audioIn: 0, audioOut: 0, cvIn: 0, cvOut: 0, gateIn: 0, gateOut: 0, stereo: false },
  };
}

export function viewModules(): HTMLElement {
  const list = filterModules(state.data.modules, f);
  const active = f.q || f.tags.size || f.statuses.size || f.missingSpecs;
  return h("div", { class: `modules-view ${draft ? "with-drawer" : ""}` },
    filters(),
    h("section", { class: "shelf-area" },
      h("div", { class: "toolbar" },
        h("label", { class: "search" }, icon("search"),
          h("input", {
            id: "search", type: "search", placeholder: "Zoek op naam, merk of functie…  ( / )", value: f.q,
            oninput: (e: Event) => { f.q = (e.target as HTMLInputElement).value; redrawShelf(); },
          })),
        h("label", { class: "zoom", title: "Grootte" },
          h("span", { class: "zs" }),
          h("input", { type: "range", min: 5, max: 13, step: 0.5, value: zoom, oninput: (e: Event) => {
            zoom = Number((e.target as HTMLInputElement).value);
            localStorage.setItem("mp:zoom", String(zoom));
            redrawShelf();
          } }),
          h("span", { class: "zl" })),
        h("button", { class: "btn primary", onclick: () => { draft = { m: newDraft(), isNew: true }; rerender(); } }, icon("plus"), "Module"),
      ),
      h("div", { id: "shelf" }, shelf(list, !!active)),
    ),
    draft && drawer(),
  );
}

function redrawShelf() {
  const el = document.getElementById("shelf");
  if (el) el.replaceChildren(...[shelf(filterModules(state.data.modules, f), !!(f.q || f.tags.size || f.statuses.size || f.missingSpecs))].flat());
}

function shelf(list: Module[], filtered: boolean) {
  if (!list.length) {
    return h("div", { class: "empty" },
      h("div", { class: "empty-t" }, filtered ? "Geen modules met deze filters" : "Nog geen modules"),
      filtered ? h("button", { class: "btn", onclick: clearFilters }, "Filters wissen")
        : h("button", { class: "btn primary", onclick: () => { draft = { m: newDraft(), isNew: true }; rerender(); } }, icon("plus"), "Eerste module toevoegen"));
  }
  const sections: [string, Module[]][] = [
    ["In bezit", list.filter((m) => m.status !== "wishlist")],
    ["Wishlist", list.filter((m) => m.status === "wishlist")],
  ];
  const u = zoom;
  return sections.filter(([, ms]) => ms.length).map(([title, ms]) => {
    const hp = ms.reduce((n, m) => n + m.hp, 0);
    const p12 = ms.reduce((n, m) => n + m.power.p12, 0);
    return h("div", { class: "shelf-sec" },
      h("div", { class: "sec-head" }, h("h2", {}, title),
        h("span", { class: "meta" }, `${ms.length} modules · ${hp} HP · ${p12} mA +12V`)),
      h("div", { class: "rack-shelf", style: { "--u": `${u}px`, "--ph": `${PANEL_H * u}px` } as any },
        ms.map((m) => {
          const p = panel(m, u, { selected: draft?.m.id === m.id });
          p.addEventListener("click", () => { openModule(m.id); rerender(); });
          return p;
        })),
    );
  });
}

function clearFilters() {
  f.q = ""; f.tags.clear(); f.statuses.clear(); f.missingSpecs = false;
  rerender();
}

function filters() {
  const counts = tagCounts(state.data);
  const toggle = <T,>(set: Set<T>, v: T) => { set.has(v) ? set.delete(v) : set.add(v); rerender(); };
  const active = f.q || f.tags.size || f.statuses.size || f.missingSpecs;
  const n = f.tags.size + f.statuses.size + (f.missingSpecs ? 1 : 0);
  return h("aside", { class: `filters ${filtersOpen ? "open" : ""}` },
    h("div", { class: "f-head" },
      h("h3", {}, "Filter"),
      h("button", { class: "btn sm f-toggle", onclick: () => { filtersOpen = !filtersOpen; rerender(); } },
        filtersOpen ? "Verbergen" : n ? `Tonen (${n} actief)` : "Tonen"),
      active && h("button", { class: "link", onclick: clearFilters }, "wissen")),
    h("div", { class: "f-block" },
      h("div", { class: "f-label" }, "Status"),
      h("div", { class: "pills" }, STATUSES.map((st) =>
        h("button", { class: `pill ${f.statuses.has(st) ? "on" : ""}`, onclick: () => toggle(f.statuses, st) },
          st === "own-design" && h("i", { class: "sdot", style: { background: "var(--acc)" } }),
          st === "diy" && h("i", { class: "sdot", style: { background: "#4fd1c5" } }),
          STATUS_LABEL[st], h("b", {}, state.data.modules.filter((m) => m.status === st).length)))),
      h("button", { class: `pill warn ${f.missingSpecs ? "on" : ""}`, onclick: () => { f.missingSpecs = !f.missingSpecs; rerender(); } },
        "HP onbekend", h("b", {}, state.data.modules.filter((m) => !m.hp).length)),
    ),
    h("div", { class: "f-block" },
      h("div", { class: "f-label" }, "Functie ", h("span", { class: "hint" }, "alle gekozen")),
      state.data.tags.map((g, gi) => {
        const used = g.tags.filter((t) => (counts.get(t)?.modules ?? 0) > 0 || f.tags.has(t));
        if (!used.length) return null;
        return h("div", { class: "f-group" },
          h("div", { class: "g-name", style: { color: groupColor(gi) } }, g.group),
          h("div", { class: "chips" }, used.map((t) => chip(t, {
            on: f.tags.has(t), count: counts.get(t)?.modules, onclick: () => toggle(f.tags, t),
          }))));
      }),
    ),
  );
}

// ---------- editor ----------
function drawer() {
  const d = draft!;
  const m = d.m;
  const preview = h("div", { class: "preview" });
  const refresh = () => {
    const u = Math.min(10, 300 / widthHP(m), 330 / PANEL_H);
    preview.replaceChildren(h("div", { class: "preview-rail", style: { "--u": `${u}px` } as any }, panel(m, u, { tip: false })));
  };
  refresh();

  const field = (label: string, ...kids: (HTMLElement | false | null)[]) => h("div", { class: "field" }, h("label", {}, label), ...kids);
  const text = (get: () => string | undefined, put: (v: string) => void, attrs: Record<string, unknown> = {}) =>
    h("input", { value: get() ?? "", oninput: (e: Event) => { put((e.target as HTMLInputElement).value); refresh(); }, ...attrs });
  const num = (get: () => number, put: (n: number) => void, opts: { step?: number; suffix?: string; min?: number } = {}) => {
    const inp = h("input", { type: "number", min: opts.min ?? 0, value: get(), inputmode: "numeric",
      oninput: (e: Event) => { put(Math.max(opts.min ?? 0, Number((e.target as HTMLInputElement).value) || 0)); refresh(); } });
    const bump = (dlt: number) => () => { put(Math.max(opts.min ?? 0, get() + dlt)); inp.value = String(get()); refresh(); };
    return h("div", { class: "stepper" },
      h("button", { class: "st", tabindex: -1, onclick: bump(-(opts.step ?? 1)) }, "−"), inp,
      h("button", { class: "st", tabindex: -1, onclick: bump(opts.step ?? 1) }, "+"),
      opts.suffix && h("span", { class: "suf" }, opts.suffix));
  };

  // functies
  const tagBox = h("div", { class: "tagbox" });
  const drawTags = () => {
    const counts = tagCounts(state.data);
    tagBox.replaceChildren(
      ...state.data.tags.map((g, gi) => h("div", { class: "tg" },
        h("span", { class: "g-name", style: { color: groupColor(gi) } }, g.group),
        h("div", { class: "chips" }, g.tags.map((t) => chip(t, {
          on: m.tags.includes(t), dim: !m.tags.includes(t) && !counts.get(t)?.modules,
          onclick: () => { m.tags = m.tags.includes(t) ? m.tags.filter((x) => x !== t) : [...m.tags, t]; drawTags(); refresh(); },
        }))))),
      ...m.tags.filter((t) => !state.data.tags.some((g) => g.tags.includes(t))).map((t) =>
        chip(t, { on: true, onclick: () => { m.tags = m.tags.filter((x) => x !== t); drawTags(); refresh(); } })),
      h("input", { class: "newtag", placeholder: "nieuwe functie + Enter", onkeydown: (e: KeyboardEvent) => {
        if (e.key !== "Enter") return;
        const inp = e.target as HTMLInputElement;
        m.tags = [...new Set([...m.tags, ...parseTags(inp.value)])];
        drawTags(); refresh();
        (tagBox.querySelector(".newtag") as HTMLInputElement).focus();
      } }),
    );
  };
  drawTags();

  const io = m.io;
  const brands = [...new Set(state.data.modules.map((x) => x.brand).filter(Boolean))].sort();

  const save = () => {
    if (!m.name.trim()) { toast("Geef de module een naam", { tone: "warn" }); (document.querySelector(".drawer input") as HTMLInputElement)?.focus(); return; }
    m.name = m.name.trim();
    if (!m.power.p5) delete m.power.p5;
    for (const k of ["firmware", "notes"] as const) if (!m[k]?.trim()) delete m[k];
    // nieuwe tags in de vocabulaire (groep Overig)
    const known = new Set(state.data.tags.flatMap((g) => g.tags));
    const fresh = m.tags.filter((t) => !known.has(t));
    if (fresh.length) {
      const g = state.data.tags.find((x) => x.group === "Overig") ?? (state.data.tags.push({ group: "Overig", tags: [] }), state.data.tags.at(-1)!);
      g.tags.push(...fresh);
    }
    if (d.isNew) {
      m.id = uniqueId(m.name, state.data.modules.map((x) => x.id));
      state.data.modules.push(m);
    } else {
      state.data.modules[state.data.modules.findIndex((x) => x.id === m.id)] = m;
    }
    const label = d.isNew ? `${m.name} toegevoegd` : `${m.name} bewaard`;
    draft = null;
    commit(label, "modules", "tags");
    toast(label, { undo: true });
  };
  const remove = () => {
    const D = state.data;
    D.modules = D.modules.filter((x) => x.id !== m.id);
    D.chains.forEach((c) => c.steps.forEach((s) => s.moduleId === m.id && delete s.moduleId));
    D.cases.forEach((c) => (c.layout = (c.layout ?? []).filter((p) => p.moduleId !== m.id)));
    draft = null;
    commit(`${m.name} verwijderd`, "modules", "chains", "cases");
    toast(`${m.name} verwijderd`, { undo: true });
  };
  const duplicate = () => {
    const copy = structuredClone(m);
    copy.id = "";
    copy.name = `${m.name} (2)`;
    draft = { m: copy, isNew: true };
    rerender();
  };

  return h("aside", { class: "drawer", onkeydown: (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
  } },
    h("div", { class: "drawer-head" },
      h("span", { class: "dh-t" }, d.isNew ? "Nieuwe module" : "Module bewerken"),
      h("button", { class: "icon-btn", title: "Sluiten (Esc)", onclick: () => { draft = null; rerender(); } }, icon("x"))),
    h("div", { class: "drawer-body" },
      preview,
      h("input", { class: "big-name", placeholder: "Naam", value: m.name, oninput: (e: Event) => { m.name = (e.target as HTMLInputElement).value; refresh(); } }),
      h("div", { class: "row2" },
        field("Merk", text(() => m.brand, (v) => (m.brand = v), { list: "brands" }), h("datalist", { id: "brands" }, brands.map((b) => h("option", { value: b })))),
        field("Firmware", text(() => m.firmware, (v) => (m.firmware = v), { placeholder: "optioneel" }))),
      field("Status", h("div", { class: "seg" }, STATUSES.map((st: Status) =>
        h("button", { class: m.status === st ? "on" : "", onclick: (e: Event) => {
          m.status = st;
          (e.currentTarget as HTMLElement).parentElement!.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === e.currentTarget));
          refresh();
        } }, STATUS_LABEL[st])))),
      h("div", { class: "row3" },
        field("Breedte", num(() => m.hp, (n) => (m.hp = n), { suffix: "HP" })),
        field("+12 V", num(() => m.power.p12, (n) => (m.power.p12 = n), { step: 5, suffix: "mA" })),
        field("−12 V", num(() => m.power.m12, (n) => (m.power.m12 = n), { step: 5, suffix: "mA" }))),
      field("Paneel", h("div", { class: "swatches" },
        h("button", { class: `sw auto ${!m.panel ? "on" : ""}`, title: "Automatisch (per merk)", onclick: (e: Event) => { delete m.panel; pick(e); } }, "A"),
        Object.entries(FINISHES).map(([k, fin]) => h("button", {
          class: `sw ${m.panel === k ? "on" : ""}`, title: fin.label, style: { background: fin.face },
          onclick: (e: Event) => { m.panel = k; pick(e); },
        })))),
      field("Functies", tagBox),
      field("Aansluitingen",
        h("div", { class: "io-grid" },
          h("span", {}), h("span", { class: "ioh" }, "in"), h("span", { class: "ioh" }, "uit"),
          h("span", { class: "iol" }, h("i", { class: "sig audio" }), "Audio"), num(() => io.audioIn, (n) => (io.audioIn = n)), num(() => io.audioOut, (n) => (io.audioOut = n)),
          h("span", { class: "iol" }, h("i", { class: "sig cv" }), "CV"), num(() => io.cvIn, (n) => (io.cvIn = n)), num(() => io.cvOut, (n) => (io.cvOut = n)),
          h("span", { class: "iol" }, h("i", { class: "sig gate" }), "Gate / trigger"), num(() => io.gateIn, (n) => (io.gateIn = n)), num(() => io.gateOut, (n) => (io.gateOut = n)),
        ),
        h("div", { class: "toggles" },
          toggle("Stereo", () => io.stereo, (b) => (io.stereo = b)),
          toggle("Line-niveau in", () => !!io.lineLevelIn, (b) => (b ? (io.lineLevelIn = true) : delete io.lineLevelIn))),
        h("p", { class: "hint" }, "Met ingevulde aansluitingen controleert een chain of modules op elkaar aansluiten."),
      ),
      field("+5 V", num(() => m.power.p5 ?? 0, (n) => (m.power.p5 = n), { step: 5, suffix: "mA" })),
      field("Notities", h("textarea", { rows: 3, oninput: (e: Event) => (m.notes = (e.target as HTMLTextAreaElement).value) }, m.notes ?? "")),
      !d.isNew && h("p", { class: "hint mono" }, `id: ${m.id}`),
    ),
    h("div", { class: "drawer-foot" },
      !d.isNew && h("button", { class: "btn ghost danger", onclick: remove }, icon("trash"), "Verwijderen"),
      !d.isNew && h("button", { class: "btn ghost", onclick: duplicate }, icon("copy"), "Kopie"),
      h("span", { class: "grow" }),
      h("button", { class: "btn", onclick: () => { draft = null; rerender(); } }, "Annuleren"),
      h("button", { class: "btn primary", onclick: save, title: "Ctrl/⌘ + Enter" }, "Opslaan")),
  );

  function pick(e: Event) {
    const b = e.currentTarget as HTMLElement;
    b.parentElement!.querySelectorAll(".sw").forEach((x) => x.classList.toggle("on", x === b));
    refresh();
  }
}

function toggle(label: string, get: () => boolean, put: (b: boolean) => void) {
  return h("label", { class: "tgl" },
    h("input", { type: "checkbox", checked: get(), onchange: (e: Event) => put((e.target as HTMLInputElement).checked) }),
    h("span", { class: "knob-t" }), label);
}

export const modulesHasDrawer = () => !!draft;
export const closeDrawer = () => { draft = null; };
export const focusSearch = () => (document.getElementById("search") as HTMLInputElement | null)?.focus();
