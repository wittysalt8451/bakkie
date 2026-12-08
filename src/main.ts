import "./style.css";
import { h, icon } from "./dom";
import { exportAll, load, mode, parseImport, setSaveListener } from "./store";
import { canUndo, initHistory, onRender, replaceAll, state, type View } from "./state";
import { closePopover, doUndo, hideTip, popover, toast } from "./ui/overlay";
import { isDragging } from "./ui/drag";
import { closeDrawer, focusSearch, modulesHasDrawer, viewModules } from "./views/modules";
import { viewChains } from "./views/chains";
import { viewCases } from "./views/cases";
import { viewFunctions } from "./views/functions";
import { gaps } from "./logic";

const VIEWS: { id: View; label: string; key: string; count: () => string | number }[] = [
  { id: "modules", label: "Modules", key: "1", count: () => state.data.modules.length },
  { id: "chains", label: "Chains", key: "2", count: () => state.data.chains.length },
  { id: "cases", label: "Cases", key: "3", count: () => state.data.cases.length },
  { id: "functions", label: "Functies", key: "4", count: () => "" },
];

let saveMsg = "";

function header() {
  const openGaps = state.data.chains.reduce((n, c) => n + gaps(c), 0);
  return h("header", { class: "topbar" },
    h("div", { class: "brand" }, logo(), h("span", {}, "Modular Planner")),
    h("nav", { class: "tabs" }, VIEWS.map((v) =>
      h("button", { class: `tab ${state.view === v.id ? "on" : ""}`, title: `${v.label} (${v.key})`, onclick: () => go(v.id) },
        v.label, v.count() !== "" && h("b", {}, v.count()),
        v.id === "chains" && openGaps > 0 && h("i", { class: "dot", title: `${openGaps} lege stappen` })))),
    h("div", { class: "top-right" },
      h("span", { class: `save ${mode}`, title: mode === "file" ? "Wijzigingen gaan direct naar data/*.json" : "Opgeslagen in deze browser. Gebruik Exporteren om ze in git te krijgen." },
        h("i"), saveMsg || (mode === "file" ? "data/*.json" : "in browser")),
      h("button", { class: "icon-btn", title: "Ongedaan maken (Ctrl/⌘+Z)", disabled: !canUndo(), onclick: doUndo }, icon("undo")),
      h("button", { class: "icon-btn", title: "Meer", onclick: (e: Event) => menu(e.currentTarget as HTMLElement) }, icon("more")),
    ),
  );
}

function logo() {
  return h("span", { class: "logo" }, h("i", { style: { width: "5px" } }), h("i", { style: { width: "9px" } }), h("i", { style: { width: "4px" } }));
}

function menu(anchor: HTMLElement) {
  const file = h("input", { type: "file", accept: "application/json", hidden: true, onchange: async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try {
      replaceAll(parseImport(await f.text()), "Import");
      toast("Data geïmporteerd", { undo: true });
    } catch (err) {
      toast(`Import mislukt: ${err}`, { tone: "warn" });
    }
  } });
  popover(anchor, h("div", { class: "menu" },
    h("button", { onclick: () => { closePopover(); exportAll(state.data); } }, icon("download"), "Exporteren (JSON)"),
    h("button", { onclick: () => file.click() }, icon("upload"), "Importeren…"), file,
    h("div", { class: "menu-sep" }),
    h("div", { class: "menu-note" }, mode === "file"
      ? "Lokaal: elke wijziging staat direct in data/*.json. Committen = bewaren."
      : "Online: wijzigingen staan in deze browser. Exporteer en zet de bestanden in data/ om ze in git te krijgen."),
    h("div", { class: "menu-sep" }),
    h("div", { class: "menu-note" }, "Sneltoetsen: 1–4 tabs · / zoeken · Ctrl/⌘+Z ongedaan · Esc sluiten"),
  ), { width: 290 });
}

function go(v: View) {
  state.view = v;
  history.replaceState(null, "", `#${v}`);
  render();
}

function render() {
  hideTip();
  // scrollposities van stroken bewaren
  const keep = new Map<string, number>();
  document.querySelectorAll<HTMLElement>("[data-scroll]").forEach((el) => keep.set(el.dataset.scroll!, el.scrollLeft));
  const view = { modules: viewModules, chains: viewChains, cases: viewCases, functions: viewFunctions }[state.view] ?? viewModules;
  const app = document.getElementById("app")!;
  app.replaceChildren(header(), h("main", { class: `main v-${state.view}` }, view()));
  document.querySelectorAll<HTMLElement>("[data-scroll]").forEach((el) => {
    const x = keep.get(el.dataset.scroll!);
    if (x) el.scrollLeft = x;
  });
}

async function main() {
  state.data = await load();
  for (const c of state.data.cases) c.layout ??= [];
  initHistory();
  onRender(render);
  setSaveListener((msg) => {
    saveMsg = msg;
    const el = document.querySelector(".save");
    if (el) el.lastChild!.textContent = msg;
    el?.classList.toggle("err", msg.includes("mislukt"));
  });
  const fromHash = location.hash.slice(1) as View;
  if (VIEWS.some((v) => v.id === fromHash)) state.view = fromHash;

  window.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement;
    const typing = t.matches("input,textarea,select") || t.isContentEditable;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey && !typing) { e.preventDefault(); doUndo(); return; }
    if (e.key === "Escape" && !isDragging()) {
      if (document.querySelector(".popover")) return;
      if (state.view === "modules" && modulesHasDrawer()) { closeDrawer(); render(); }
      return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    const v = VIEWS.find((x) => x.key === e.key);
    if (v) { go(v.id); return; }
    if (e.key === "/") { e.preventDefault(); if (state.view !== "modules") go("modules"); focusSearch(); }
  });
  window.addEventListener("hashchange", () => {
    const v = location.hash.slice(1) as View;
    if (v !== state.view && VIEWS.some((x) => x.id === v)) { state.view = v; render(); }
  });
  let rt = 0;
  window.addEventListener("resize", () => {
    if (state.view !== "cases" && state.view !== "chains") return;
    clearTimeout(rt); rt = window.setTimeout(() => !isDragging() && render(), 150);
  });
  render();
}
main();
