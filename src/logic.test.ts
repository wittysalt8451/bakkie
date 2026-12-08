import { describe, expect, it } from "vitest";
import { autoPlace, candidates, filterModules, fits, link, moveTag, parseTags, place, renameTag, summarizeCase, uniqueId } from "./logic";
import type { Data, Module } from "./types";

const io0 = { audioIn: 0, audioOut: 0, cvIn: 0, cvOut: 0, gateIn: 0, gateOut: 0, stereo: false };
const mod = (id: string, tags: string[], extra: Partial<Module> = {}): Module => ({
  id, name: id, brand: "", hp: 4, power: { p12: 10, m12: 5 }, status: "owned", tags, io: { ...io0 }, ...extra,
});

const data = (): Data => ({
  modules: [
    mod("a", ["looper", "line-in"]),
    mod("b", ["looper"], { status: "wishlist" }),
    mod("c", ["mixer"], { io: { ...io0, audioIn: 2, audioOut: 2, stereo: true, lineLevelIn: true } }),
    mod("d", ["granular"], { hp: 0 }),
  ],
  chains: [
    { id: "x", name: "X", favorite: false, steps: [{ role: "looper", moduleId: "a" }, { role: "envelope-follower" }, { role: "mixer", moduleId: "c" }] },
    { id: "y", name: "Y", favorite: true, steps: [{ role: "looper", moduleId: "a" }, { role: "granular", moduleId: "d" }] },
  ],
  cases: [{ id: "k", name: "K", hp: 10, rows: 1, power: { p12: 25, m12: 100 }, chainIds: ["x", "y"], layout: [] }],
  tags: [{ group: "G", tags: ["looper", "mixer"] }, { group: "H", tags: [] }],
});

describe("library en chains", () => {
  it("filtert op meerdere tags met EN en op status", () => {
    const d = data();
    const f = (o: object) => filterModules(d.modules, { q: "", statuses: new Set(), tags: new Set(), missingSpecs: false, ...o }).map((m) => m.id);
    expect(f({ tags: new Set(["looper", "line-in"]) })).toEqual(["a"]);
    expect(f({ statuses: new Set(["wishlist"]) })).toEqual(["b"]);
    expect(f({ missingSpecs: true })).toEqual(["d"]);
  });
  it("kandidaten: eigen modules eerst, line-in via io-vlag", () => {
    const d = data();
    expect(candidates(d.modules, "looper").map((m) => m.id)).toEqual(["a", "b"]);
    expect(candidates(d.modules, "line-in").map((m) => m.id)).toEqual(["a", "c"]);
  });
  it("signaalcheck tussen stappen", () => {
    const seq = mod("seq", [], { io: { ...io0, gateOut: 4 } });
    const cym = mod("cym", [], { io: { ...io0, gateIn: 2, cvIn: 2, audioOut: 1 } });
    const loop = mod("loop", [], { io: { ...io0, audioIn: 2, audioOut: 2 } });
    expect(link(seq, cym)).toMatchObject({ kind: "gate", level: "ok" });
    expect(link(loop, cym).level).toBe("warn"); // audio uit, alleen CV/gate in
    expect(link(cym, loop)).toMatchObject({ kind: "audio", level: "ok" });
    expect(link(loop, mod("p", [])).level).toBe("unknown"); // I/O niet ingevuld
  });
});

describe("case", () => {
  it("unieke modules, gedeeld, gaten, totalen", () => {
    const d = data();
    const s = summarizeCase(d.cases[0], d);
    expect(s.modules.map((x) => x.module.id)).toEqual(["a", "c", "d"]);
    expect(s.modules[0].chains).toEqual(["X", "Y"]);
    expect(s.gaps).toEqual([{ chain: "X", role: "envelope-follower" }]);
    expect(s.hp).toBe(8);
    expect(s.p12).toBe(30);
    expect(s.unknownSpecs.map((m) => m.id)).toEqual(["d"]);
    expect(s.unplaced.length).toBe(3);
  });
  it("plaatsen: binnen de case, geen overlap", () => {
    const d = data();
    const cs = d.cases[0];
    expect(fits(cs, d, "a", 0, 0)).toBe(true);
    place(cs, "a", 0, 0);
    expect(fits(cs, d, "c", 0, 2)).toBe(false); // overlap met a (0–4)
    expect(fits(cs, d, "c", 0, 4)).toBe(true);
    expect(fits(cs, d, "c", 0, 7)).toBe(false); // valt buiten 10 HP
    expect(fits(cs, d, "c", 1, 0)).toBe(false); // rij bestaat niet
  });
  it("automatisch plaatsen; losse module telt mee", () => {
    const d = data();
    const cs = d.cases[0];
    d.modules.push(mod("e", ["power"], { hp: 2 }));
    place(cs, "e", 0, 8);
    // d heeft geen HP en telt als 8: die gaat eerst en vult de vrije 8 HP
    const left = autoPlace(cs, d, ["a", "c", "d"]);
    expect(left).toEqual(["a", "c"]);
    const s = summarizeCase(cs, d);
    expect(s.modules.find((x) => x.module.id === "e")?.chains).toEqual([]);
    expect(s.hp).toBe(10);
  });
});

describe("tags", () => {
  it("hernoemen voegt samen en past rollen aan", () => {
    const d = data();
    renameTag(d, "looper", "mixer");
    expect(d.tags[0].tags).toEqual(["mixer"]);
    expect(d.modules[0].tags).toEqual(["mixer", "line-in"]);
    expect(d.chains[0].steps[0].role).toBe("mixer");
  });
  it("verplaatsen naar andere groep", () => {
    const d = data();
    moveTag(d, "looper", "H");
    expect(d.tags[0].tags).toEqual(["mixer"]);
    expect(d.tags[1].tags).toEqual(["looper"]);
  });
  it("hulpjes", () => {
    expect(parseTags("Envelope Follower, looper,looper")).toEqual(["envelope-follower", "looper"]);
    expect(uniqueId("Source d'Énergie", ["source-d-energie"])).toBe("source-d-energie-2");
  });
});
