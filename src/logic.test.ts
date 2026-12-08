import { describe, expect, it } from "vitest";
import { candidates, filterModules, parseTags, renameTag, summarizeCase, uniqueId } from "./logic";
import type { Data, Module } from "./types";

const mod = (id: string, tags: string[], extra: Partial<Module> = {}): Module => ({
  id, name: id, brand: "", hp: 4, power: { p12: 10, m12: 5 }, status: "owned", tags,
  io: { audioIn: 0, audioOut: 0, cvIn: 0, cvOut: 0, gateIn: 0, gateOut: 0, stereo: false }, ...extra,
});

const data = (): Data => ({
  modules: [
    mod("a", ["looper", "line-in"]),
    mod("b", ["looper"], { status: "wishlist" }),
    mod("c", ["mixer"], { io: { audioIn: 2, audioOut: 2, cvIn: 0, cvOut: 0, gateIn: 0, gateOut: 0, stereo: true, lineLevelIn: true } }),
    mod("d", ["granular"], { hp: 0 }),
  ],
  chains: [
    { id: "x", name: "X", favorite: false, steps: [{ role: "looper", moduleId: "a" }, { role: "envelope-follower" }, { role: "mixer", moduleId: "c" }] },
    { id: "y", name: "Y", favorite: true, steps: [{ role: "looper", moduleId: "a" }, { role: "granular", moduleId: "d" }] },
  ],
  cases: [{ id: "k", name: "K", hp: 10, rows: 1, power: { p12: 25, m12: 100 }, chainIds: ["x", "y"] }],
  tags: [{ group: "G", tags: ["looper", "mixer"] }],
});

describe("logic", () => {
  it("filtert op meerdere tags met EN en op status", () => {
    const d = data();
    expect(filterModules(d.modules, { q: "", statuses: new Set(), tags: new Set(["looper", "line-in"]), missingSpecs: false }).map((m) => m.id)).toEqual(["a"]);
    expect(filterModules(d.modules, { q: "", statuses: new Set(["wishlist"]), tags: new Set(), missingSpecs: false }).map((m) => m.id)).toEqual(["b"]);
    expect(filterModules(d.modules, { q: "", statuses: new Set(), tags: new Set(), missingSpecs: true }).map((m) => m.id)).toEqual(["d"]);
  });
  it("kandidaten: eigen modules eerst, line-in via io-vlag", () => {
    const d = data();
    expect(candidates(d.modules, "looper").map((m) => m.id)).toEqual(["a", "b"]);
    expect(candidates(d.modules, "line-in").map((m) => m.id)).toEqual(["a", "c"]);
  });
  it("case: unieke modules, gedeeld, gaten, totalen", () => {
    const d = data();
    const s = summarizeCase(d.cases[0], d);
    expect(s.modules.map((x) => x.module.id)).toEqual(["a", "c", "d"]);
    expect(s.modules[0].chains).toEqual(["X", "Y"]);
    expect(s.gaps).toEqual([{ chain: "X", role: "envelope-follower" }]);
    expect(s.hp).toBe(8);
    expect(s.p12).toBe(30);
    expect(s.unknownSpecs.map((m) => m.id)).toEqual(["d"]);
  });
  it("hernoemen voegt samen en past rollen aan", () => {
    const d = data();
    renameTag(d, "looper", "mixer");
    expect(d.tags[0].tags).toEqual(["mixer"]);
    expect(d.modules[0].tags).toEqual(["mixer", "line-in"]);
    expect(d.chains[0].steps[0].role).toBe("mixer");
  });
  it("hulpjes", () => {
    expect(parseTags("Envelope Follower, looper,looper")).toEqual(["envelope-follower", "looper"]);
    expect(uniqueId("Source d'Énergie", ["source-d-energie"])).toBe("source-d-energie-2");
  });
});
