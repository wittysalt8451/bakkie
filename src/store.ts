import type { Collection, Data } from "./types";
import seedModules from "../data/modules.json";
import seedChains from "../data/chains.json";
import seedCases from "../data/cases.json";
import seedTags from "../data/tags.json";

const KEYS: Collection[] = ["modules", "chains", "cases", "tags"];
const LS = "modular-planner:";

/** "file": dev-server schrijft naar data/*.json. "local": statische build, opslag in localStorage. */
export let mode: "file" | "local" = "local";

export async function load(): Promise<Data> {
  try {
    if (!import.meta.env.DEV) throw new Error("statische build");
    const parts = await Promise.all(KEYS.map(async (k) => {
      const r = await fetch(`./api/data/${k}`);
      if (!r.ok || !r.headers.get("content-type")?.includes("json")) throw new Error(k);
      return r.json();
    }));
    mode = "file";
    return Object.fromEntries(KEYS.map((k, i) => [k, parts[i]])) as unknown as Data;
  } catch {
    mode = "local";
    const seed = { modules: seedModules, chains: seedChains, cases: seedCases, tags: seedTags } as unknown as Data;
    const out = {} as Record<Collection, unknown>;
    for (const k of KEYS) {
      const raw = localStorage.getItem(LS + k);
      out[k] = raw ? JSON.parse(raw) : structuredClone(seed[k]);
    }
    return out as unknown as Data;
  }
}

const timers = new Map<Collection, number>();
export let onSaveState: (msg: string) => void = () => {};
export const setSaveListener = (f: (msg: string) => void) => (onSaveState = f);

export function save(data: Data, key: Collection) {
  clearTimeout(timers.get(key));
  timers.set(key, window.setTimeout(async () => {
    const body = JSON.stringify(data[key]);
    if (mode === "local") {
      localStorage.setItem(LS + key, body);
      onSaveState("opgeslagen in browser");
      return;
    }
    try {
      const r = await fetch(`./api/data/${key}`, { method: "PUT", body });
      if (!r.ok) throw new Error(await r.text());
      onSaveState(`opgeslagen · data/${key}.json`);
    } catch (e) {
      onSaveState(`opslaan mislukt: ${e}`);
    }
  }, 250));
}

export function exportAll(data: Data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(blob),
    download: `modular-planner-${new Date().toISOString().slice(0, 10)}.json`,
  });
  a.click();
  URL.revokeObjectURL(a.href);
}

export function parseImport(text: string): Data {
  const d = JSON.parse(text);
  for (const k of KEYS) if (!Array.isArray(d[k])) throw new Error(`"${k}" ontbreekt of is geen lijst`);
  return d as Data;
}

export const ALL_KEYS = KEYS;
