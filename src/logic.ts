import type { Case, Chain, Data, Module, Placement, Status, Tag } from "./types";

export const STATUS_RANK: Record<Status, number> = { owned: 0, "own-design": 1, diy: 2, wishlist: 3 };

export function slugify(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
}

export function uniqueId(base: string, taken: Iterable<string>): string {
  const set = new Set(taken);
  let id = slugify(base);
  for (let i = 2; set.has(id); i++) id = `${slugify(base)}-${i}`;
  return id;
}

/** Komma-gescheiden invoer → tags. "Envelope Follower" wordt "envelope-follower". */
export function parseTags(s: string): Tag[] {
  return [...new Set(s.split(",").map((t) => slugify(t)).filter((t) => t && t !== "item"))];
}

/** HP 0 = specs nog niet ingevuld. Stroom 0 kan echt zijn (passief, voeding). */
export const specsMissing = (m: Module) => !m.hp;
/** Breedte voor tekenen/plaatsen; onbekend telt als 8 HP. */
export const widthHP = (m: Module) => m.hp || 8;

export interface ModuleFilter { q: string; statuses: Set<Status>; tags: Set<Tag>; missingSpecs: boolean }

/** Tags combineren met EN: een module moet alle gekozen tags hebben. */
export function filterModules(mods: Module[], f: ModuleFilter): Module[] {
  const q = f.q.trim().toLowerCase();
  return mods.filter((m) =>
    (f.statuses.size === 0 || f.statuses.has(m.status)) &&
    [...f.tags].every((t) => m.tags.includes(t)) &&
    (!f.missingSpecs || specsMissing(m)) &&
    (!q || [m.name, m.brand, m.firmware ?? "", m.notes ?? "", ...m.tags].join(" ").toLowerCase().includes(q)),
  ).sort(byStatusThenName);
}

export function byStatusThenName(a: Module, b: Module) {
  return STATUS_RANK[a.status] - STATUS_RANK[b.status] || a.name.localeCompare(b.name);
}

/** Modules die een rol kunnen vervullen: tag-match, en voor `line-in` ook io.lineLevelIn. */
export function candidates(mods: Module[], role: Tag): Module[] {
  return mods.filter((m) => isCandidate(m, role)).sort(byStatusThenName);
}
export const isCandidate = (m: Module, role: Tag) => m.tags.includes(role) || (role === "line-in" && !!m.io.lineLevelIn);

export const gaps = (c: Chain) => c.steps.filter((s) => !s.moduleId).length;

// ---------- signaal tussen twee stappen ----------
export type Signal = "audio" | "cv" | "gate";
export interface Link { kind: Signal | "unknown"; level: "ok" | "warn" | "bad" | "unknown"; text: string }

export const ioKnown = (m: Module) =>
  m.io.audioIn + m.io.audioOut + m.io.cvIn + m.io.cvOut + m.io.gateIn + m.io.gateOut > 0;

const SIG_NL: Record<Signal, string> = { audio: "audio", cv: "CV", gate: "gate/trigger" };

/** Kan `a` iets sturen naar `b`? Alleen te beoordelen als van beide de I/O is ingevuld. */
export function link(a?: Module, b?: Module): Link {
  if (!a || !b) return { kind: "unknown", level: "unknown", text: "" };
  if (a.id === b.id) return { kind: "unknown", level: "ok", text: "zelfde module" };
  if (!ioKnown(a) || !ioKnown(b)) return { kind: "unknown", level: "unknown", text: "I/O niet ingevuld" };
  const out = { audio: a.io.audioOut, cv: a.io.cvOut, gate: a.io.gateOut };
  const inp = { audio: b.io.audioIn, cv: b.io.cvIn, gate: b.io.gateIn };
  const order: Signal[] = ["audio", "gate", "cv"];
  for (const k of order) if (out[k] && inp[k]) return { kind: k, level: "ok", text: `${SIG_NL[k]}` };
  const outs = order.filter((k) => out[k]);
  const ins = order.filter((k) => inp[k]);
  if (!outs.length) return { kind: "unknown", level: "bad", text: `${a.name} heeft geen uitgangen` };
  if (!ins.length) return { kind: "unknown", level: "bad", text: `${b.name} heeft geen ingangen` };
  return {
    kind: outs[0], level: "warn",
    text: `${a.name} stuurt ${outs.map((k) => SIG_NL[k]).join("/")}, ${b.name} heeft alleen ${ins.map((k) => SIG_NL[k]).join("/")}-ingangen`,
  };
}

// ---------- tags ----------
export function tagCounts(d: Data): Map<Tag, { modules: number; roles: number }> {
  const out = new Map<Tag, { modules: number; roles: number }>();
  const get = (t: Tag) => out.get(t) ?? (out.set(t, { modules: 0, roles: 0 }), out.get(t)!);
  d.tags.forEach((g) => g.tags.forEach(get));
  d.modules.forEach((m) => m.tags.forEach((t) => get(t).modules++));
  d.chains.forEach((c) => c.steps.forEach((s) => s.role && get(s.role).roles++));
  return out;
}

/** Hernoemt een tag in vocabulaire, modules en chain-rollen. Samenvoegen als `to` al bestaat. */
export function renameTag(d: Data, from: Tag, to: Tag) {
  const swap = (ts: Tag[]) => [...new Set(ts.map((t) => (t === from ? to : t)))];
  d.tags.forEach((g) => (g.tags = swap(g.tags)));
  const seen = new Set<Tag>();
  d.tags.forEach((g) => (g.tags = g.tags.filter((t) => !seen.has(t) && seen.add(t))));
  d.modules.forEach((m) => (m.tags = swap(m.tags)));
  d.chains.forEach((c) => c.steps.forEach((s) => s.role === from && (s.role = to)));
}

export function deleteTag(d: Data, tag: Tag) {
  d.tags.forEach((g) => (g.tags = g.tags.filter((t) => t !== tag)));
  d.modules.forEach((m) => (m.tags = m.tags.filter((t) => t !== tag)));
}

/** Zet een tag in groep `group` (of in geen groep), op positie `index`. */
export function moveTag(d: Data, tag: Tag, group: string | null, index?: number) {
  d.tags.forEach((g) => (g.tags = g.tags.filter((t) => t !== tag)));
  const g = group && d.tags.find((x) => x.group === group);
  if (g) g.tags.splice(index ?? g.tags.length, 0, tag);
}

// ---------- case ----------
export function chainModuleIds(cs: Case, d: Data): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const cid of cs.chainIds) {
    const ch = d.chains.find((c) => c.id === cid);
    if (!ch) continue;
    for (const s of ch.steps) {
      if (!s.moduleId) continue;
      const list = out.get(s.moduleId) ?? (out.set(s.moduleId, []), out.get(s.moduleId)!);
      if (!list.includes(ch.name)) list.push(ch.name);
    }
  }
  return out;
}

export interface CaseModule { module: Module; chains: string[]; placed?: Placement }
export interface CaseSummary {
  modules: CaseModule[];
  unplaced: CaseModule[];
  missingIds: string[];
  gaps: { chain: string; role: Tag }[];
  hp: number; p12: number; m12: number; p5: number;
  capacity: number;
  unknownSpecs: Module[];
}

/** Modules in een case = modules uit de gekozen chains + los geplaatste modules. */
export function summarizeCase(cs: Case, d: Data): CaseSummary {
  const byId = new Map(d.modules.map((m) => [m.id, m]));
  const fromChains = chainModuleIds(cs, d);
  const ids = new Set([...fromChains.keys(), ...(cs.layout ?? []).map((p) => p.moduleId)]);
  const missingIds = [...ids].filter((id) => !byId.has(id));
  const modules: CaseModule[] = [...ids].filter((id) => byId.has(id)).map((id) => ({
    module: byId.get(id)!,
    chains: fromChains.get(id) ?? [],
    placed: cs.layout?.find((p) => p.moduleId === id),
  })).sort((a, b) => byStatusThenName(a.module, b.module));
  const gapList: CaseSummary["gaps"] = [];
  for (const cid of cs.chainIds) {
    const ch = d.chains.find((c) => c.id === cid);
    ch?.steps.forEach((s) => !s.moduleId && gapList.push({ chain: ch.name, role: s.role }));
  }
  const sum = (f: (m: Module) => number) => modules.reduce((n, { module }) => n + f(module), 0);
  return {
    modules,
    unplaced: modules.filter((x) => !x.placed),
    missingIds,
    gaps: gapList,
    hp: sum((m) => m.hp),
    p12: sum((m) => m.power.p12),
    m12: sum((m) => m.power.m12),
    p5: sum((m) => m.power.p5 ?? 0),
    capacity: cs.hp * cs.rows,
    unknownSpecs: modules.map((x) => x.module).filter(specsMissing),
  };
}

/** Past module `id` op rij/x zonder overlap en binnen de case? */
export function fits(cs: Case, d: Data, id: string, row: number, x: number): boolean {
  const m = d.modules.find((mm) => mm.id === id);
  if (!m || row < 0 || row >= cs.rows || x < 0 || x + widthHP(m) > cs.hp) return false;
  return !(cs.layout ?? []).some((p) => {
    if (p.moduleId === id || p.row !== row) return false;
    const o = d.modules.find((mm) => mm.id === p.moduleId);
    return o ? x < p.x + widthHP(o) && p.x < x + widthHP(m) : false;
  });
}

export function place(cs: Case, id: string, row: number, x: number) {
  cs.layout = (cs.layout ?? []).filter((p) => p.moduleId !== id);
  cs.layout.push({ moduleId: id, row, x });
}

export function unplace(cs: Case, id: string) {
  cs.layout = (cs.layout ?? []).filter((p) => p.moduleId !== id);
}

/** Eerste vrije plek (rij voor rij, links naar rechts) of null. */
export function firstFree(cs: Case, d: Data, id: string): { row: number; x: number } | null {
  for (let row = 0; row < cs.rows; row++) {
    for (let x = 0; x <= cs.hp; x++) if (fits(cs, d, id, row, x)) return { row, x };
  }
  return null;
}

/** Plaatst ongeplaatste modules, breedste eerst. Geeft de modules terug die niet pasten. */
export function autoPlace(cs: Case, d: Data, ids: string[]): string[] {
  const left: string[] = [];
  const w = (id: string) => widthHP(d.modules.find((m) => m.id === id)!);
  for (const id of [...ids].sort((a, b) => w(b) - w(a))) {
    const spot = firstFree(cs, d, id);
    spot ? place(cs, id, spot.row, spot.x) : left.push(id);
  }
  return left;
}
