import type { Case, Chain, Collection, Data, Module, Status, Tag } from "./types";
import { STATUSES } from "./types";
import {
  candidates, deleteTag, filterModules, gaps, parseTags, renameTag, summarizeCase,
  tagCounts, uniqueId, type ModuleFilter,
} from "./logic";
import { exportAll, load, mode, parseImport, save, setSaveListener, ALL_KEYS } from "./store";

// ---------- mini-DOM ----------
type Attrs = Record<string, unknown>;
type Child = Node | string | number | false | null | undefined | Child[];
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false || v === null) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === "class") el.className = String(v);
    else if (k in el && typeof v !== "string") (el as any)[k] = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  const add = (c: Child) => {
    if (Array.isArray(c)) c.forEach(add);
    else if (c !== false && c !== null && c !== undefined) el.append(c instanceof Node ? c : String(c));
  };
  kids.forEach(add);
  return el;
}
const $ = (id: string) => document.getElementById(id)!;

// ---------- state ----------
let data: Data;
type View = "library" | "chains" | "cases" | "tags";
const VIEWS: [View, string][] = [["library", "Library"], ["chains", "Chains"], ["cases", "Cases"], ["tags", "Tags"]];
const ui = {
  view: (location.hash.slice(1) as View) || "library",
  filter: { q: "", statuses: new Set<Status>(), tags: new Set<Tag>(), missingSpecs: false } as ModuleFilter,
  moduleId: null as string | null,
  chainId: null as string | null,
  caseId: null as string | null,
};

function commit(...keys: Collection[]) {
  keys.forEach((k) => save(data, k));
  render();
}

const allTags = (): Tag[] => [...tagCounts(data).keys()].sort();
const modById = (id?: string) => data.modules.find((m) => m.id === id);

function render() {
  location.hash = ui.view;
  $("tabs").replaceChildren(...VIEWS.map(([v, label]) =>
    h("button", { class: ui.view === v ? "on" : "", onclick: () => { ui.view = v; render(); } }, label)));
  const view = { library: viewLibrary, chains: viewChains, cases: viewCases, tags: viewTags }[ui.view] ?? viewLibrary;
  $("app").replaceChildren(view(), tagDatalist());
}

function tagDatalist() {
  return h("datalist", { id: "taglist" }, allTags().map((t) => h("option", { value: t })));
}

const statusBadge = (s: Status) => h("span", { class: `status ${s}` }, s);
const tagChip = (t: Tag, on: boolean, onclick: () => void, extra = "") =>
  h("span", { class: `chip ${on ? "on" : ""} ${extra}`, onclick }, t);

// ---------- Library ----------
function viewLibrary() {
  const f = ui.filter;
  const results = h("div");
  const counts = tagCounts(data);

  const drawResults = () => {
    const list = filterModules(data.modules, f);
    results.replaceChildren(
      h("p", { class: "muted" }, `${list.length} van ${data.modules.length} modules`),
      h("table", {},
        h("thead", {}, h("tr", {},
          h("th", {}, "Module"), h("th", {}, "Status"), h("th", { class: "num" }, "HP"),
          h("th", { class: "num" }, "+12"), h("th", { class: "num" }, "−12"), h("th", {}, "Tags"))),
        h("tbody", {}, list.map((m) => h("tr", {
          class: ui.moduleId === m.id ? "sel" : "",
          onclick: () => { ui.moduleId = m.id; render(); },
        },
          h("td", {}, h("strong", {}, m.name), " ", h("span", { class: "muted" }, m.brand),
            m.firmware && h("div", { class: "muted" }, `fw: ${m.firmware}`)),
          h("td", {}, statusBadge(m.status)),
          h("td", { class: "num" }, m.hp || h("span", { class: "warn" }, "?")),
          h("td", { class: "num" }, m.hp ? m.power.p12 : h("span", { class: "warn" }, "?")),
          h("td", { class: "num" }, m.hp ? m.power.m12 : "–"),
          h("td", {}, m.tags.length ? m.tags.map((t) => tagChip(t, f.tags.has(t), () => toggle(f.tags, t)))
            : h("span", { class: "warn" }, "geen tags")),
        ))),
      ),
    );
  };
  const toggle = <T,>(set: Set<T>, v: T) => { set.has(v) ? set.delete(v) : set.add(v); render(); };

  const sidebar = h("div", { class: "panel" },
    h("input", {
      type: "search", placeholder: "Zoek naam, merk, tag…", value: f.q, style: "width:100%",
      oninput: (e: Event) => { f.q = (e.target as HTMLInputElement).value; drawResults(); },
    }),
    h("h3", {}, "Status"),
    STATUSES.map((s) => tagChip(s, f.statuses.has(s), () => toggle(f.statuses, s))),
    h("h3", {}, "Specs"),
    tagChip("HP/stroom ontbreekt", f.missingSpecs, () => { f.missingSpecs = !f.missingSpecs; render(); }),
    h("h3", {}, "Functie (alle gekozen tags)"),
    data.tags.map((g) => h("div", { class: "taggroup" },
      h("div", { class: "muted" }, g.group),
      g.tags.map((t) => tagChip(t, f.tags.has(t), () => toggle(f.tags, t), counts.get(t)?.modules ? "" : "dim")))),
    (f.tags.size || f.statuses.size || f.q || f.missingSpecs) &&
      h("button", { onclick: () => { f.tags.clear(); f.statuses.clear(); f.q = ""; f.missingSpecs = false; render(); } }, "Filters wissen"),
  );

  drawResults();
  const editing = ui.moduleId === "__new" ? null : modById(ui.moduleId ?? undefined);
  return h("div", { class: "cols", style: "grid-template-columns: 240px 1fr 380px" },
    sidebar,
    h("div", {}, h("div", { class: "row", style: "margin-bottom:.5rem" },
      h("button", { class: "primary", onclick: () => { ui.moduleId = "__new"; render(); } }, "+ Module")), results),
    (ui.moduleId && (editing || ui.moduleId === "__new")) ? moduleForm(editing) : h("div", { class: "muted" }, "Kies een module om te bewerken."),
  );
}

function moduleForm(m: Module | null | undefined) {
  const isNew = !m;
  const d: Module = m ? structuredClone(m) : {
    id: "", name: "", brand: "", hp: 0, power: { p12: 0, m12: 0 }, status: "owned", tags: [],
    io: { audioIn: 0, audioOut: 0, cvIn: 0, cvOut: 0, gateIn: 0, gateOut: 0, stereo: false },
  };
  const num = (get: () => number, set: (n: number) => void) =>
    h("input", { type: "number", min: 0, value: get(), oninput: (e: Event) => set(Number((e.target as HTMLInputElement).value) || 0) });
  const text = (get: () => string | undefined, set: (s: string) => void, attrs: Attrs = {}) =>
    h("input", { value: get() ?? "", oninput: (e: Event) => set((e.target as HTMLInputElement).value), ...attrs });
  const check = (get: () => boolean | undefined, set: (b: boolean) => void, label: string) =>
    h("label", {}, h("input", { type: "checkbox", checked: !!get(), onchange: (e: Event) => set((e.target as HTMLInputElement).checked) }), " ", label);

  const tagBox = h("div");
  const drawTags = () => tagBox.replaceChildren(h("div", {},
    d.tags.map((t) => h("span", { class: "chip on", title: "verwijderen", onclick: () => { d.tags = d.tags.filter((x) => x !== t); drawTags(); } }, `${t} ×`))),
    h("input", {
      list: "taglist", placeholder: "tag toevoegen + Enter", style: "width:100%;margin-top:.3rem",
      onkeydown: (e: KeyboardEvent) => {
        if (e.key !== "Enter") return;
        const inp = e.target as HTMLInputElement;
        d.tags = [...new Set([...d.tags, ...parseTags(inp.value)])];
        drawTags();
        (tagBox.querySelector("input") as HTMLInputElement).focus();
      },
    }),
  );
  drawTags();

  const io = d.io;
  const submit = () => {
    if (!d.name.trim()) return alert("Naam is verplicht.");
    if (isNew) {
      d.id = uniqueId(d.name, data.modules.map((x) => x.id));
      data.modules.push(d);
    } else {
      data.modules[data.modules.findIndex((x) => x.id === d.id)] = d;
    }
    if (!d.power.p5) delete d.power.p5;
    for (const k of ["firmware", "notes"] as const) if (!d[k]?.trim()) delete d[k];
    ui.moduleId = d.id;
    commit("modules");
  };
  const remove = () => {
    const used = data.chains.filter((c) => c.steps.some((s) => s.moduleId === d.id));
    if (!confirm(`${d.name} verwijderen?${used.length ? `\nWordt gebruikt in: ${used.map((c) => c.name).join(", ")} (wordt daar een gat).` : ""}`)) return;
    data.modules = data.modules.filter((x) => x.id !== d.id);
    data.chains.forEach((c) => c.steps.forEach((s) => s.moduleId === d.id && delete s.moduleId));
    ui.moduleId = null;
    commit("modules", "chains");
  };

  return h("div", { class: "panel" },
    h("h2", {}, isNew ? "Nieuwe module" : d.name),
    h("div", { class: "form" },
      "Naam", text(() => d.name, (v) => (d.name = v)),
      "Merk", text(() => d.brand, (v) => (d.brand = v)),
      "Status", h("select", { onchange: (e: Event) => (d.status = (e.target as HTMLSelectElement).value as Status) },
        STATUSES.map((s) => h("option", { value: s, selected: s === d.status }, s))),
      "HP", num(() => d.hp, (n) => (d.hp = n)),
      "Stroom (mA)", h("div", { class: "row" },
        "+12", num(() => d.power.p12, (n) => (d.power.p12 = n)),
        "−12", num(() => d.power.m12, (n) => (d.power.m12 = n)),
        "+5", num(() => d.power.p5 ?? 0, (n) => (d.power.p5 = n))),
      "Firmware", text(() => d.firmware, (v) => (d.firmware = v)),
      "Tags", tagBox,
      "Audio in/uit", h("div", { class: "row" }, num(() => io.audioIn, (n) => (io.audioIn = n)), num(() => io.audioOut, (n) => (io.audioOut = n))),
      "CV in/uit", h("div", { class: "row" }, num(() => io.cvIn, (n) => (io.cvIn = n)), num(() => io.cvOut, (n) => (io.cvOut = n))),
      "Gate in/uit", h("div", { class: "row" }, num(() => io.gateIn, (n) => (io.gateIn = n)), num(() => io.gateOut, (n) => (io.gateOut = n))),
      h("span"), h("div", { class: "row" }, check(() => io.stereo, (b) => (io.stereo = b), "stereo"),
        check(() => io.lineLevelIn, (b) => (io.lineLevelIn = b || undefined), "line/gitaar direct in")),
      "Notities", h("textarea", { rows: 3, oninput: (e: Event) => (d.notes = (e.target as HTMLTextAreaElement).value) }, d.notes ?? ""),
    ),
    !isNew && h("p", { class: "muted" }, `id: ${d.id}`),
    h("div", { class: "row", style: "margin-top:.6rem" },
      h("button", { class: "primary", onclick: submit }, "Opslaan"),
      h("button", { onclick: () => { ui.moduleId = null; render(); } }, "Annuleren"),
      !isNew && h("button", { class: "danger", onclick: remove }, "Verwijderen")),
  );
}

// ---------- Chains ----------
function viewChains() {
  const chains = [...data.chains].sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name));
  const ch = data.chains.find((c) => c.id === ui.chainId) ?? chains[0];
  if (ch) ui.chainId = ch.id;

  const newChain = () => {
    const name = prompt("Naam van de chain?", "Nieuwe chain");
    if (!name) return;
    const c: Chain = { id: uniqueId(name, data.chains.map((x) => x.id)), name, steps: [], favorite: false };
    data.chains.push(c);
    ui.chainId = c.id;
    commit("chains");
  };

  const list = h("div", { class: "panel list" },
    h("button", { class: "primary", onclick: newChain, style: "margin-bottom:.5rem" }, "+ Chain"),
    chains.map((c) => h("div", { class: `item ${c.id === ch?.id ? "sel" : ""}`, onclick: () => { ui.chainId = c.id; render(); } },
      h("span", {}, c.favorite ? "★ " : "", c.name),
      gaps(c) ? h("span", { class: "warn" }, `${gaps(c)} gat`) : h("span", { class: "ok" }, "✓"))),
  );
  return h("div", { class: "cols" }, list, ch ? chainEditor(ch) : h("p", { class: "muted" }, "Nog geen chains."));
}

function chainEditor(c: Chain) {
  const step = (i: number) => {
    const s = c.steps[i];
    const cands = s.role ? candidates(data.modules, s.role) : [];
    const candIds = new Set(cands.map((m) => m.id));
    const others = data.modules.filter((m) => !candIds.has(m.id)).sort((a, b) => a.name.localeCompare(b.name));
    const assigned = modById(s.moduleId);
    const label = (m: Module) => `${m.name}${m.status !== "owned" ? ` (${m.status})` : ""}`;
    const move = (d: number) => {
      const j = i + d;
      if (j < 0 || j >= c.steps.length) return;
      [c.steps[i], c.steps[j]] = [c.steps[j], c.steps[i]];
      commit("chains");
    };
    return h("div", { class: `step ${s.moduleId ? "" : "gap"}` },
      h("div", { class: "muted" }, i + 1),
      h("div", {},
        h("input", { list: "taglist", value: s.role, placeholder: "functie", style: "width:100%",
          onchange: (e: Event) => { s.role = parseTags((e.target as HTMLInputElement).value)[0] ?? ""; commit("chains"); } })),
      h("div", {},
        h("select", { style: "width:100%", onchange: (e: Event) => {
          const v = (e.target as HTMLSelectElement).value;
          v ? (s.moduleId = v) : delete s.moduleId;
          commit("chains");
        } },
          h("option", { value: "" }, "— gat —"),
          h("optgroup", { label: cands.length ? `Kandidaten (${s.role})` : `Geen module met tag “${s.role}”` },
            cands.map((m) => h("option", { value: m.id, selected: m.id === s.moduleId }, label(m)))),
          others.length > 0 && h("optgroup", { label: "Overige modules" },
            others.map((m) => h("option", { value: m.id, selected: m.id === s.moduleId }, label(m))))),
        assigned && !candIds.has(assigned.id) && h("div", { class: "warn" }, `${assigned.name} heeft geen tag “${s.role}”`),
        !s.moduleId && h("div", { class: "muted" },
          cands.length ? `kandidaten: ${cands.map((m) => m.name).join(", ")}` : h("span", { class: "warn" }, "geen kandidaten in library")),
        h("input", { value: s.note ?? "", placeholder: "notitie", style: "width:100%;margin-top:.25rem",
          onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); v ? (s.note = v) : delete s.note; commit("chains"); } }),
      ),
      h("div", { class: "row" },
        h("button", { title: "omhoog", onclick: () => move(-1) }, "↑"),
        h("button", { title: "omlaag", onclick: () => move(1) }, "↓"),
        h("button", { class: "danger", title: "verwijderen", onclick: () => { c.steps.splice(i, 1); commit("chains"); } }, "×")),
    );
  };

  const addRole = h("input", { list: "taglist", placeholder: "rol toevoegen + Enter",
    onkeydown: (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;
      const roles = parseTags((e.target as HTMLInputElement).value);
      roles.forEach((role) => {
        const cands = candidates(data.modules, role).filter((m) => m.status === "owned");
        c.steps.push(cands.length === 1 ? { role, moduleId: cands[0].id } : { role });
      });
      commit("chains");
      (document.querySelector("[data-addrole]") as HTMLInputElement | null)?.focus();
    } });
  addRole.dataset.addrole = "";

  const usedIn = data.cases.filter((cs) => cs.chainIds.includes(c.id));
  return h("div", { class: "panel" },
    h("div", { class: "row" },
      h("input", { value: c.name, style: "font-weight:600;flex:1", onchange: (e: Event) => { c.name = (e.target as HTMLInputElement).value; commit("chains"); } }),
      h("button", { onclick: () => { c.favorite = !c.favorite; commit("chains"); } }, c.favorite ? "★ favoriet" : "☆ favoriet"),
      h("button", { onclick: () => {
        const copy = structuredClone(c);
        copy.id = uniqueId(c.name + " kopie", data.chains.map((x) => x.id));
        copy.name = c.name + " (kopie)";
        data.chains.push(copy); ui.chainId = copy.id; commit("chains");
      } }, "Dupliceren"),
      h("button", { class: "danger", onclick: () => {
        if (!confirm(`Chain “${c.name}” verwijderen?`)) return;
        data.chains = data.chains.filter((x) => x.id !== c.id);
        data.cases.forEach((cs) => (cs.chainIds = cs.chainIds.filter((id) => id !== c.id)));
        ui.chainId = null; commit("chains", "cases");
      } }, "Verwijderen")),
    h("p", { class: "muted" },
      c.steps.map((s) => s.role || "?").join(" → ") || "Nog geen rollen.",
      gaps(c) ? h("span", { class: "warn" }, ` — ${gaps(c)} gat(en)`) : "",
      usedIn.length ? ` · in case: ${usedIn.map((x) => x.name).join(", ")}` : ""),
    c.steps.map((_, i) => step(i)),
    h("div", { class: "row", style: "margin-top:.6rem" }, addRole,
      h("span", { class: "muted" }, "Eén eigen module met die tag wordt automatisch toegewezen.")),
  );
}

// ---------- Cases ----------
function viewCases() {
  const cs = data.cases.find((c) => c.id === ui.caseId) ?? data.cases[0];
  if (cs) ui.caseId = cs.id;
  const newCase = () => {
    const name = prompt("Naam van de case?", "Nieuwe case");
    if (!name) return;
    const c: Case = { id: uniqueId(name, data.cases.map((x) => x.id)), name, hp: 84, rows: 1, power: { p12: 0, m12: 0 }, chainIds: [] };
    data.cases.push(c); ui.caseId = c.id; commit("cases");
  };
  return h("div", { class: "cols" },
    h("div", { class: "panel list" },
      h("button", { class: "primary", onclick: newCase, style: "margin-bottom:.5rem" }, "+ Case"),
      data.cases.map((c) => h("div", { class: `item ${c.id === cs?.id ? "sel" : ""}`, onclick: () => { ui.caseId = c.id; render(); } }, c.name))),
    cs ? caseEditor(cs) : h("p", { class: "muted" }, "Nog geen cases."),
  );
}

function caseEditor(cs: Case) {
  const sum = summarizeCase(cs, data);
  const num = (get: () => number, set: (n: number) => void) =>
    h("input", { type: "number", min: 0, value: get(), onchange: (e: Event) => { set(Number((e.target as HTMLInputElement).value) || 0); commit("cases"); } });
  const meter = (label: string, used: number, budget: number, unit: string) => {
    const over = budget > 0 && used > budget;
    return h("div", {},
      h("div", { class: "row", style: "justify-content:space-between" },
        h("span", {}, label),
        h("span", { class: over ? "warn" : "" }, `${used} / ${budget || "?"} ${unit}`,
          budget ? ` (${over ? "+" : ""}${used - budget > 0 ? used - budget : budget - used} ${over ? "te veel" : "vrij"})` : "")),
      h("div", { class: `meter ${over ? "over" : ""}` }, h("div", { style: `width:${budget ? Math.min(100, (used / budget) * 100) : 0}%` })));
  };

  return h("div", { class: "cols wide" },
    h("div", { class: "panel" },
      h("div", { class: "row" },
        h("input", { value: cs.name, style: "font-weight:600;flex:1", onchange: (e: Event) => { cs.name = (e.target as HTMLInputElement).value; commit("cases"); } }),
        h("button", { class: "danger", onclick: () => {
          if (!confirm(`Case “${cs.name}” verwijderen?`)) return;
          data.cases = data.cases.filter((x) => x.id !== cs.id); ui.caseId = null; commit("cases");
        } }, "Verwijderen")),
      h("h3", {}, `Modules (${sum.modules.length} uniek)`),
      sum.modules.length ? h("table", {},
        h("thead", {}, h("tr", {}, h("th", {}, "Module"), h("th", {}, "Status"), h("th", { class: "num" }, "HP"),
          h("th", { class: "num" }, "+12"), h("th", { class: "num" }, "−12"), h("th", {}, "Chains"))),
        h("tbody", {}, sum.modules.map(({ module: m, chains }) => h("tr", { onclick: () => { ui.view = "library"; ui.moduleId = m.id; render(); } },
          h("td", {}, m.name),
          h("td", {}, statusBadge(m.status)),
          h("td", { class: "num" }, m.hp || h("span", { class: "warn" }, "?")),
          h("td", { class: "num" }, m.hp ? m.power.p12 : h("span", { class: "warn" }, "?")),
          h("td", { class: "num" }, m.hp ? m.power.m12 : "–"),
          h("td", {}, chains.length > 1 ? h("strong", {}, `gedeeld: ${chains.join(", ")}`) : chains[0]))))) :
        h("p", { class: "muted" }, "Kies chains rechts."),
      sum.gaps.length > 0 && [h("h3", {}, "Gaten"),
        h("ul", {}, sum.gaps.map((g) => {
          const c = candidates(data.modules, g.role);
          return h("li", {}, h("span", { class: "warn" }, g.role), ` in ${g.chain}`,
            h("span", { class: "muted" }, c.length ? ` — kandidaten: ${c.map((m) => `${m.name} (${m.status})`).join(", ")}` : " — geen kandidaten"));
        }))],
      sum.missingIds.length > 0 && h("p", { class: "warn" }, `Onbekende module-id's in chains: ${sum.missingIds.join(", ")}`),
    ),
    h("div", { class: "panel" },
      h("div", { class: "form" },
        "HP per rij", num(() => cs.hp, (n) => (cs.hp = n)),
        "Rijen", num(() => cs.rows, (n) => (cs.rows = n)),
        "Budget +12", num(() => cs.power.p12, (n) => (cs.power.p12 = n)),
        "Budget −12", num(() => cs.power.m12, (n) => (cs.power.m12 = n))),
      h("h3", {}, "Totaal"),
      meter("HP", sum.hp, sum.capacity, "HP"),
      meter("+12 V", sum.p12, cs.power.p12, "mA"),
      meter("−12 V", sum.m12, cs.power.m12, "mA"),
      sum.p5 > 0 && h("p", {}, `+5 V: ${sum.p5} mA`),
      sum.unknownSpecs.length > 0 && h("p", { class: "warn" },
        `Totalen onvolledig — HP/stroom onbekend voor: ${sum.unknownSpecs.map((m) => m.name).join(", ")}`),
      h("h3", {}, "Chains"),
      data.chains.map((c) => h("label", { style: "display:block" },
        h("input", { type: "checkbox", checked: cs.chainIds.includes(c.id), onchange: (e: Event) => {
          cs.chainIds = (e.target as HTMLInputElement).checked ? [...cs.chainIds, c.id] : cs.chainIds.filter((x) => x !== c.id);
          commit("cases");
        } }), " ", c.favorite ? "★ " : "", c.name, gaps(c) ? h("span", { class: "warn" }, ` (${gaps(c)} gat)`) : "")),
    ),
  );
}

// ---------- Tags ----------
function viewTags() {
  const counts = tagCounts(data);
  const grouped = new Set(data.tags.flatMap((g) => g.tags));
  const loose = [...counts.keys()].filter((t) => !grouped.has(t)).sort();

  const row = (t: Tag, group?: string) => {
    const c = counts.get(t) ?? { modules: 0, roles: 0 };
    return h("tr", { style: "cursor:default" },
      h("td", {}, t),
      h("td", { class: "num" }, c.modules || h("span", { class: "muted" }, 0)),
      h("td", { class: "num" }, c.roles || h("span", { class: "muted" }, 0)),
      h("td", {}, h("select", { onchange: (e: Event) => {
        const to = (e.target as HTMLSelectElement).value;
        data.tags.forEach((g) => (g.tags = g.tags.filter((x) => x !== t)));
        if (to) data.tags.find((g) => g.group === to)!.tags.push(t);
        commit("tags");
      } }, h("option", { value: "" }, "— geen groep —"), data.tags.map((g) => h("option", { value: g.group, selected: g.group === group }, g.group)))),
      h("td", {}, h("div", { class: "row" },
        h("button", { onclick: () => {
          const to = parseTags(prompt(`Hernoem “${t}” naar (bestaande tag = samenvoegen):`, t) ?? "")[0];
          if (!to || to === t) return;
          renameTag(data, t, to); commit("tags", "modules", "chains");
        } }, "Hernoem"),
        h("button", { class: "danger", disabled: c.roles > 0, title: c.roles ? "in gebruik als chain-rol" : "", onclick: () => {
          if (c.modules && !confirm(`“${t}” weghalen bij ${c.modules} module(s)?`)) return;
          deleteTag(data, t); commit("tags", "modules");
        } }, "Verwijder"))),
    );
  };
  const table = (tags: Tag[], group?: string) => h("table", {},
    h("thead", {}, h("tr", {}, h("th", {}, "Tag"), h("th", { class: "num" }, "Modules"), h("th", { class: "num" }, "Rollen"), h("th", {}, "Groep"), h("th", {}, ""))),
    h("tbody", {}, tags.map((t) => row(t, group))));

  return h("div", { class: "panel", style: "max-width:800px" },
    h("div", { class: "row" },
      h("input", { placeholder: "nieuwe tag(s) + Enter", list: "taglist", onkeydown: (e: KeyboardEvent) => {
        if (e.key !== "Enter") return;
        const g = data.tags.find((x) => x.group === "Overig") ?? (data.tags.push({ group: "Overig", tags: [] }), data.tags.at(-1)!);
        parseTags((e.target as HTMLInputElement).value).forEach((t) => !counts.has(t) && g.tags.push(t));
        commit("tags");
      } }),
      h("button", { onclick: () => {
        const name = prompt("Naam nieuwe groep?");
        if (name && !data.tags.some((g) => g.group === name)) { data.tags.push({ group: name, tags: [] }); commit("tags"); }
      } }, "+ Groep")),
    data.tags.map((g) => [h("h3", {}, g.group), g.tags.length ? table(g.tags, g.group) : h("p", { class: "muted" }, "leeg")]),
    loose.length > 0 && [h("h3", {}, "Niet gegroepeerd"), table(loose)],
  );
}

// ---------- start ----------
async function main() {
  data = await load();
  setSaveListener((msg) => { $("savestate").textContent = msg; });
  $("savestate").textContent = mode === "file" ? "opslag: data/*.json" : "opslag: browser (gebruik Export voor git)";
  $("export").onclick = () => exportAll(data);
  ($("import") as HTMLInputElement).onchange = async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const imported = parseImport(await file.text());
      if (!confirm("Alle huidige data vervangen door de import?")) return;
      data = imported;
      commit(...ALL_KEYS);
    } catch (err) {
      alert(`Import mislukt: ${err}`);
    }
  };
  window.addEventListener("hashchange", () => {
    const v = location.hash.slice(1) as View;
    if (v !== ui.view && VIEWS.some(([x]) => x === v)) { ui.view = v; render(); }
  });
  render();
}
main();
