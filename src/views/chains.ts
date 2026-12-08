import { h, icon, s, starIcon } from "../dom";
import type { Chain, Module, Tag } from "../types";
import { candidates, gaps, isCandidate, link, parseTags, tagCounts, uniqueId, byStatusThenName } from "../logic";
import { commit, rerender, state } from "../state";
import { chip, emptySlot, groupColor, panel, PANEL_H, tagColor } from "../ui/panel";
import { draggable, dropZone, type DragInfo, type Payload } from "../ui/drag";
import { closePopover, popover, toast } from "../ui/overlay";

let chainId: string | null = null;
let stepSel: number | null = null;
let dockQ = "";
let onlyFit = true;

let U = 6;        // schaal in de flow, past zich aan de breedte aan
const DOCK_U = 5; // schaal in het dock

const mod = (id?: string) => state.data.modules.find((m) => m.id === id);

export function viewChains(): HTMLElement {
  const D = state.data;
  const list = [...D.chains].sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name));
  let ch = D.chains.find((c) => c.id === chainId) ?? list[0];
  chainId = ch?.id ?? null;
  if (ch && stepSel !== null && stepSel >= ch.steps.length) stepSel = null;

  return h("div", { class: "chains-view" },
    h("aside", { class: "chain-list" },
      h("button", { class: "btn primary wide", onclick: newChain }, icon("plus"), "Nieuwe chain"),
      list.map((c) => chainCard(c, c.id === chainId)),
      !list.length && h("p", { class: "hint" }, "Een chain is een reeks functies, bv. clock → sequencer → drums → mixer. Per functie kies je een module."),
    ),
    ch ? editor(ch) : h("section", { class: "empty" },
      h("div", { class: "empty-t" }, "Nog geen chains"),
      h("button", { class: "btn primary", onclick: newChain }, icon("plus"), "Nieuwe chain")),
  );
}

function newChain() {
  const name = "Nieuwe chain";
  const c: Chain = { id: uniqueId(name, state.data.chains.map((x) => x.id)), name, steps: [], favorite: false };
  state.data.chains.push(c);
  chainId = c.id; stepSel = null;
  commit("Chain aangemaakt", "chains");
  requestAnimationFrame(() => { const t = document.querySelector<HTMLInputElement>(".chain-title"); t?.focus(); t?.select(); });
}

function chainCard(c: Chain, sel: boolean) {
  const g = gaps(c);
  return h("button", { class: `chain-card ${sel ? "sel" : ""}`, onclick: () => { chainId = c.id; stepSel = null; rerender(); } },
    h("div", { class: "cc-top" },
      c.favorite && h("span", { class: "fav" }, starIcon(true)),
      h("span", { class: "cc-name" }, c.name),
      g ? h("span", { class: "cc-gap" }, `${g} leeg`) : c.steps.length ? h("span", { class: "cc-ok" }, "✓") : null),
    h("div", { class: "cc-strip" }, c.steps.length ? c.steps.map((st) =>
      h("i", { class: st.moduleId ? "" : "hole", style: { "--c": tagColor(st.role) } as any, title: st.role }))
      : h("span", { class: "hint" }, "leeg")),
  );
}

// ---------- editor ----------
/** Kiest de grootste schaal (4–6 px/HP) waarbij de hele chain in beeld past. */
function fitScale(c: Chain) {
  const avail = Math.min(window.innerWidth, document.documentElement.clientWidth) - (window.innerWidth > 860 ? 360 : 60);
  const widths = c.steps.map((st) => mod(st.moduleId)?.hp || 8);
  for (let u = 6; u >= 4; u -= 0.25) {
    const total = widths.reduce((n, w) => n + Math.max(122, w * u + 24), 0) + 40 * c.steps.length + 150;
    if (total <= avail) return u;
  }
  return 4;
}

function editor(c: Chain) {
  const D = state.data;
  U = fitScale(c);
  const uniq = [...new Set(c.steps.map((s) => s.moduleId).filter(Boolean))].map((id) => mod(id)).filter(Boolean) as Module[];
  const hp = uniq.reduce((n, m) => n + m.hp, 0);
  const p12 = uniq.reduce((n, m) => n + m.power.p12, 0);
  const inCases = D.cases.filter((cs) => cs.chainIds.includes(c.id));

  const flow = h("div", { class: "flow-in hscroll", dataset: { scroll: "flow" } });
  flow.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && flow.scrollWidth > flow.clientWidth) { flow.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
  const markOverflow = () => {
    flow.classList.toggle("ovf-r", flow.scrollLeft + flow.clientWidth < flow.scrollWidth - 4);
    flow.classList.toggle("ovf-l", flow.scrollLeft > 4);
  };
  flow.addEventListener("scroll", markOverflow);
  requestAnimationFrame(() => {
    markOverflow();
    flow.querySelector(".step.sel")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  c.steps.forEach((st, i) => {
    if (i > 0) flow.append(cable(mod(c.steps[i - 1].moduleId), mod(st.moduleId)));
    flow.append(stepCard(c, i));
  });
  flow.append(addCard(c));

  return h("section", { class: "chain-main" },
    h("div", { class: "chain-head" },
      h("input", { class: "chain-title", value: c.name, spellcheck: false,
        onchange: (e: Event) => { c.name = (e.target as HTMLInputElement).value.trim() || "Naamloos"; commit("Naam gewijzigd", "chains"); },
        onkeydown: (e: KeyboardEvent) => e.key === "Enter" && (e.target as HTMLInputElement).blur() }),
      h("button", { class: `icon-btn fav ${c.favorite ? "on" : ""}`, title: "Favoriet", onclick: () => { c.favorite = !c.favorite; commit(c.favorite ? "Favoriet" : "Geen favoriet", "chains"); } }, starIcon(c.favorite)),
      h("button", { class: "icon-btn", title: "Dupliceren", onclick: () => {
        const copy = structuredClone(c);
        copy.id = uniqueId(c.name + " kopie", D.chains.map((x) => x.id));
        copy.name = `${c.name} (kopie)`; copy.favorite = false;
        D.chains.push(copy); chainId = copy.id;
        commit("Chain gedupliceerd", "chains");
      } }, icon("copy")),
      h("button", { class: "icon-btn danger", title: "Verwijderen", onclick: () => {
        D.chains = D.chains.filter((x) => x.id !== c.id);
        D.cases.forEach((cs) => (cs.chainIds = cs.chainIds.filter((id) => id !== c.id)));
        chainId = null; stepSel = null;
        commit(`Chain “${c.name}” verwijderd`, "chains", "cases");
        toast(`Chain “${c.name}” verwijderd`, { undo: true });
      } }, icon("trash")),
    ),
    h("div", { class: "chain-stats" },
      stat(c.steps.length, "stappen"),
      stat(gaps(c), "leeg", gaps(c) ? "warn" : ""),
      stat(uniq.length, "modules"),
      stat(hp, "HP"),
      stat(p12, "mA +12V"),
      inCases.length > 0 && h("span", { class: "in-cases" }, "in ", inCases.map((x) => h("b", {}, x.name))),
    ),
    h("div", { class: "flow" }, flow),
    stepSel !== null && c.steps[stepSel] ? stepDetail(c, stepSel) : h("p", { class: "hint center" },
      c.steps.length ? "Sleep modules uit het dock naar een stap · sleep stappen aan de greep om de volgorde te wijzigen · klik een stap voor details"
        : "Begin met + Functie, of sleep een module uit het dock naar de lege plek."),
    dock(c),
  );
}

const stat = (n: number, label: string, cls = "") => h("span", { class: `stat ${cls}` }, h("b", {}, n), label);

function cable(a?: Module, b?: Module) {
  const l = link(a, b);
  const y = 44 + PANEL_H * U * 0.78;
  const col = l.level === "bad" ? "var(--danger)" : l.level === "warn" ? "var(--acc)" : l.kind === "unknown" ? "#6b6f78" : `var(--sig-${l.kind})`;
  return h("div", { class: `cable ${l.level}`, title: l.text || "", style: { "--cy": `${y}px`, "--cc": col } as any },
    s("svg", { width: 40, height: 40, viewBox: "0 0 40 40" },
      s("path", { class: "c-shadow", d: "M4 6 C 12 32, 28 32, 36 6" }),
      s("path", { class: "c-line", d: "M4 6 C 12 32, 28 32, 36 6" }),
      s("rect", { class: "plug", x: 0, y: 2, width: 7, height: 8, rx: 1.5 }),
      s("rect", { class: "plug", x: 33, y: 2, width: 7, height: 8, rx: 1.5 })),
    (l.level === "bad" || l.level === "warn") && h("span", { class: "c-warn" }, icon("warn", 12)),
  );
}

function stepCard(c: Chain, i: number) {
  const st = c.steps[i];
  const m = mod(st.moduleId);
  const nCand = candidates(state.data.modules, st.role).length;
  const mismatch = m && st.role && !isCandidate(m, st.role);
  const card = h("div", { class: `step ${stepSel === i ? "sel" : ""} ${m ? "" : "gap"}`, style: { "--c": tagColor(st.role) } as any },
    h("div", { class: "step-top" },
      h("span", { class: "grip", title: "Sleep om te verplaatsen" }, icon("grip")),
      h("button", { class: "role", title: "Functie wijzigen", onclick: (e: Event) => rolePicker(e.currentTarget as HTMLElement, st.role, (r) => { st.role = r; commit("Functie gewijzigd", "chains"); }) },
        h("i"), st.role || "functie?"),
      h("button", { class: "icon-btn xs rm", title: "Stap verwijderen", onclick: () => {
        c.steps.splice(i, 1); stepSel = null;
        commit("Stap verwijderd", "chains");
        toast("Stap verwijderd", { undo: true });
      } }, icon("x", 12)),
    ),
    h("div", { class: "step-slot" },
      m ? modInStep(c, i, m) : emptySlot(8, U, nCand ? `${nCand} passend` : "geen\nmodule")),
    h("div", { class: "step-name" },
      m ? [h("b", {}, m.name), mismatch && h("span", { class: "mis", title: `${m.name} heeft functie “${st.role}” niet` }, icon("warn", 12))]
        : h("span", { class: "muted" }, "leeg")),
    st.note && h("div", { class: "step-note" }, st.note),
  );
  card.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("button")) return;
    stepSel = stepSel === i ? null : i; rerender();
  });
  draggable(card, () => ({ kind: "step", chainId: c.id, index: i }), { handle: ".grip" });
  dropZone(card, {
    accepts: (p) => (p.kind === "module") || (p.kind === "step" && p.chainId === c.id && p.index !== i),
    over: (info, el) => {
      if (info.payload.kind !== "step") return;
      const r = el.getBoundingClientRect();
      const before = info.x < r.left + r.width / 2;
      el.classList.toggle("ins-before", before);
      el.classList.toggle("ins-after", !before);
    },
    leave: (el) => el.classList.remove("ins-before", "ins-after"),
    drop: (info, el) => {
      const p = info.payload;
      if (p.kind === "module") {
        assign(c, i, p);
      } else if (p.kind === "step") {
        const r = el.getBoundingClientRect();
        let to = info.x < r.left + r.width / 2 ? i : i + 1;
        const [moved] = c.steps.splice(p.index, 1);
        if (p.index < to) to--;
        c.steps.splice(to, 0, moved);
        stepSel = to;
        commit("Volgorde gewijzigd", "chains");
      }
    },
  });
  return card;
}

function modInStep(c: Chain, i: number, m: Module) {
  const p = panel(m, U);
  draggable(p, () => ({ kind: "module", moduleId: m.id, from: { type: "step", chainId: c.id, index: i } }));
  return p;
}

/** Module (uit dock of andere stap) op stap i zetten. Tussen stappen = wisselen. */
function assign(c: Chain, i: number, p: Extract<Payload, { kind: "module" }>) {
  const st = c.steps[i];
  if (p.from.type === "step" && p.from.chainId === c.id) {
    if (p.from.index === i) return;
    const other = c.steps[p.from.index];
    const mine = st.moduleId;
    st.moduleId = p.moduleId;
    mine ? (other.moduleId = mine) : delete other.moduleId;
  } else {
    st.moduleId = p.moduleId;
  }
  if (!st.role) st.role = mod(p.moduleId)?.tags[0] ?? "";
  stepSel = i;
  commit(`${mod(p.moduleId)?.name} geplaatst`, "chains");
}

function addCard(c: Chain) {
  const card = h("div", { class: "step add" },
    h("button", { class: "add-btn", onclick: (e: Event) => rolePicker(e.currentTarget as HTMLElement, "", (r) => {
      const own = candidates(state.data.modules, r).filter((m) => m.status === "owned");
      c.steps.push(own.length === 1 ? { role: r, moduleId: own[0].id } : { role: r });
      stepSel = c.steps.length - 1;
      commit("Stap toegevoegd", "chains");
    }) }, icon("plus", 22), h("span", {}, "Functie")),
    h("span", { class: "add-hint" }, "of sleep een module hierheen"),
  );
  dropZone(card, {
    accepts: (p) => p.kind === "module",
    drop: (info) => {
      const p = info.payload as Extract<Payload, { kind: "module" }>;
      const m = mod(p.moduleId)!;
      if (p.from.type === "step" && p.from.chainId === c.id) {
        const [moved] = c.steps.splice(p.from.index, 1);
        c.steps.push(moved);
      } else {
        c.steps.push({ role: m.tags[0] ?? "", moduleId: m.id });
      }
      stepSel = c.steps.length - 1;
      commit(`${m.name} toegevoegd`, "chains");
    },
  });
  return card;
}

function stepDetail(c: Chain, i: number) {
  const st = c.steps[i];
  const m = mod(st.moduleId);
  const cands = candidates(state.data.modules, st.role);
  return h("div", { class: "step-detail", style: { "--c": tagColor(st.role) } as any },
    h("div", { class: "sd-col" },
      h("div", { class: "sd-label" }, `Stap ${i + 1}`),
      h("div", { class: "sd-role" }, h("i"), st.role || "geen functie"),
      m && st.role && !isCandidate(m, st.role) && h("div", { class: "sd-warn" },
        `${m.name} heeft de functie “${st.role}” niet.`,
        h("button", { class: "btn sm", onclick: () => { m.tags.push(st.role); commit(`Functie toegevoegd aan ${m.name}`, "modules"); } }, `Voeg “${st.role}” toe aan ${m.name}`)),
      h("input", { class: "sd-note", placeholder: "Notitie bij deze stap…", value: st.note ?? "",
        onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); v ? (st.note = v) : delete st.note; commit("Notitie", "chains"); } }),
    ),
    h("div", { class: "sd-col grow" },
      h("div", { class: "sd-label" }, cands.length ? `Passend voor “${st.role}” — klik om te kiezen` : `Geen module met “${st.role}” in je library`),
      h("div", { class: "cand-list" }, cands.map((cm) =>
        h("button", { class: `cand ${cm.id === st.moduleId ? "on" : ""} ${cm.status}`, onclick: () => {
          cm.id === st.moduleId ? delete st.moduleId : (st.moduleId = cm.id);
          commit(cm.id === st.moduleId ? `${cm.name} gekozen` : "Module losgekoppeld", "chains");
        } }, h("b", {}, cm.name), h("span", {}, cm.status === "owned" ? `${cm.hp} HP` : cm.status)))),
      m && h("button", { class: "btn ghost sm", onclick: () => { delete st.moduleId; commit("Module losgekoppeld", "chains"); } }, icon("x", 12), "Module loskoppelen"),
    ),
  );
}

// ---------- dock ----------
function dock(c: Chain) {
  const st = stepSel !== null ? c.steps[stepSel] : undefined;
  const role = st?.role;
  const q = dockQ.trim().toLowerCase();
  let mods = state.data.modules.filter((m) => !q || `${m.name} ${m.brand} ${m.tags.join(" ")}`.toLowerCase().includes(q));
  const fit = (m: Module) => !!role && isCandidate(m, role);
  if (role && onlyFit && mods.some(fit)) mods = mods.filter(fit);
  mods.sort((a, b) => Number(fit(b)) - Number(fit(a)) || byStatusThenName(a, b));
  const used = new Set(c.steps.map((x) => x.moduleId));

  const strip = h("div", { class: "dock-strip hscroll", dataset: { scroll: "dock" }, style: { "--u": `${DOCK_U}px` } as any },
    mods.map((m) => {
      const p = panel(m, DOCK_U, { glow: fit(m), dim: !!role && !onlyFit && !fit(m), badge: used.has(m.id) ? "✓" : "" });
      p.addEventListener("click", () => {
        if (stepSel === null || !c.steps[stepSel]) { toast("Sleep de module naar een stap, of klik eerst een stap aan"); return; }
        assign(c, stepSel, { kind: "module", moduleId: m.id, from: { type: "shelf" } });
      });
      draggable(p, () => ({ kind: "module", moduleId: m.id, from: { type: "shelf" } }));
      return p;
    }),
    !mods.length && h("p", { class: "hint" }, "Geen modules gevonden."),
  );

  const el = h("div", { class: "dock" },
    h("div", { class: "dock-head" },
      h("span", { class: "dock-t" }, "Modules"),
      role ? h("span", { class: "dock-ctx", style: { "--c": tagColor(role) } as any },
        h("label", { class: "tgl sm" },
          h("input", { type: "checkbox", checked: onlyFit, onchange: (e: Event) => { onlyFit = (e.target as HTMLInputElement).checked; rerender(); } }),
          h("span", { class: "knob-t" }), "alleen passend voor ", h("b", {}, role)))
        : h("span", { class: "hint" }, "Klik een stap om passende modules te zien"),
      h("span", { class: "grow" }),
      h("label", { class: "search sm" }, icon("search"),
        h("input", { type: "search", placeholder: "zoek", value: dockQ, oninput: (e: Event) => {
          dockQ = (e.target as HTMLInputElement).value;
          const pos = (e.target as HTMLInputElement).selectionStart;
          rerender();
          const inp = document.querySelector<HTMLInputElement>(".dock .search input");
          inp?.focus(); inp?.setSelectionRange(pos, pos);
        } })),
    ),
    strip,
  );
  dropZone(el, {
    accepts: (p) => p.kind === "module" && p.from.type === "step",
    drop: (info: DragInfo) => {
      const p = info.payload as Extract<Payload, { kind: "module" }>;
      if (p.from.type !== "step") return;
      const ch = state.data.chains.find((x) => x.id === (p.from as any).chainId);
      if (ch) delete ch.steps[p.from.index].moduleId;
      commit("Module losgekoppeld", "chains");
    },
  });
  return el;
}

// ---------- functiekiezer ----------
export function rolePicker(anchor: HTMLElement, current: Tag, done: (t: Tag) => void) {
  const counts = tagCounts(state.data);
  const body = h("div", { class: "picker" });
  const input = h("input", { class: "pk-input", placeholder: "Zoek of maak een functie…", value: "" });
  const results = h("div", { class: "pk-res" });
  const pickTag = (t: Tag) => { closePopover(); if (t && t !== current) done(t); };
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const groups = state.data.tags.map((g, gi) => ({ g, gi, tags: g.tags.filter((t) => !q || t.includes(q)) })).filter((x) => x.tags.length);
    const exact = state.data.tags.some((g) => g.tags.includes(parseTags(q)[0] ?? ""));
    results.replaceChildren(
      ...groups.map(({ g, gi, tags }) => h("div", { class: "pk-group" },
        h("div", { class: "g-name", style: { color: groupColor(gi) } }, g.group),
        h("div", { class: "chips" }, tags.map((t) => chip(t, {
          on: t === current, count: counts.get(t)?.modules, onclick: () => pickTag(t),
          dim: !counts.get(t)?.modules,
        }))))),
      q && !exact ? h("button", { class: "btn sm pk-new", onclick: () => pickTag(parseTags(q)[0]) }, icon("plus", 12), `Nieuwe functie “${parseTags(q)[0]}”`) : "",
    );
  };
  input.addEventListener("input", draw);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const q = parseTags(input.value)[0];
    const first = results.querySelector<HTMLElement>(".chip");
    if (first && !state.data.tags.some((g) => g.tags.includes(q))) first.click();
    else if (q) pickTag(q);
  });
  draw();
  body.append(input, results);
  popover(anchor, body, { width: 360 });
  input.focus();
}

