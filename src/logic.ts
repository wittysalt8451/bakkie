import type { Case, Chain, Data, Module, Status, Tag } from "./types";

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

export function parseTags(s: string): Tag[] {
  return [...new Set(s.split(",").map((t) => slugify(t)).filter((t) => t && t !== "item"))];
}

/** HP 0 = specs nog niet ingevuld. Stroom 0 kan echt zijn (passief, voeding). */
export const specsMissing = (m: Module) => !m.hp;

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
  return mods.filter((m) => m.tags.includes(role) || (role === "line-in" && m.io.lineLevelIn))
    .sort(byStatusThenName);
}

export const gaps = (c: Chain) => c.steps.filter((s) => !s.moduleId).length;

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
  // voorkom dubbele tag in andere groep
  const seen = new Set<Tag>();
  d.tags.forEach((g) => (g.tags = g.tags.filter((t) => !seen.has(t) && seen.add(t))));
  d.modules.forEach((m) => (m.tags = swap(m.tags)));
  d.chains.forEach((c) => c.steps.forEach((s) => s.role === from && (s.role = to)));
}

export function deleteTag(d: Data, tag: Tag) {
  d.tags.forEach((g) => (g.tags = g.tags.filter((t) => t !== tag)));
  d.modules.forEach((m) => (m.tags = m.tags.filter((t) => t !== tag)));
}

export interface CaseSummary {
  modules: { module: Module; chains: string[] }[];
  missingIds: string[];
  gaps: { chain: string; role: Tag }[];
  hp: number; p12: number; m12: number; p5: number;
  capacity: number;
  unknownSpecs: Module[];
}

export function summarizeCase(cs: Case, d: Data): CaseSummary {
  const byId = new Map(d.modules.map((m) => [m.id, m]));
  const used = new Map<string, Set<string>>();
  const missing = new Set<string>();
  const gapList: CaseSummary["gaps"] = [];
  for (const cid of cs.chainIds) {
    const ch = d.chains.find((c) => c.id === cid);
    if (!ch) continue;
    for (const s of ch.steps) {
      if (!s.moduleId) { gapList.push({ chain: ch.name, role: s.role }); continue; }
      if (!byId.has(s.moduleId)) { missing.add(s.moduleId); continue; }
      (used.get(s.moduleId) ?? used.set(s.moduleId, new Set()).get(s.moduleId)!).add(ch.name);
    }
  }
  const modules = [...used].map(([id, chains]) => ({ module: byId.get(id)!, chains: [...chains] }))
    .sort((a, b) => byStatusThenName(a.module, b.module));
  const sum = (f: (m: Module) => number) => modules.reduce((n, { module }) => n + f(module), 0);
  return {
    modules,
    missingIds: [...missing],
    gaps: gapList,
    hp: sum((m) => m.hp),
    p12: sum((m) => m.power.p12),
    m12: sum((m) => m.power.m12),
    p5: sum((m) => m.power.p5 ?? 0),
    capacity: cs.hp * cs.rows,
    unknownSpecs: modules.map((x) => x.module).filter(specsMissing),
  };
}
