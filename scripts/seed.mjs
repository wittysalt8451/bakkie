// Eenmalig: genereert de start-data. Daarna is data/*.json de bron.
import { writeFileSync } from "node:fs";
const rows = [
  ["pams-pro", "Pamela's PRO Workout", "ALM", "clock clock-div lfo euclidean random"],
  ["bitbox-mk2", "Bitbox mk2", "1010music", "sampler looper recorder slicer line-in", { lineLevelIn: true }],
  ["versio-granulita", "Versio (Granulita)", "Noise Engineering", "granular freeze texture", {}, "Granulita"],
  ["electus-versio", "Electus Versio", "Noise Engineering", "", {}, undefined, "Tags: TODO"],
  ["perkons-voice", "Perkons Voice", "Erica Synths", "drum-voice"],
  ["erica-cymbals", "Cymbals", "Erica Synths", "cymbal hihat drum-voice"],
  ["erica-snare", "Snare", "Erica Synths", "snare drum-voice"],
  ["hihatsa", "hihatsA", "", "hihat drum-voice"],
  ["kickforce2000", "Kickforce2000", "96audio", "kick drum-voice", {}, undefined, "Eigen ontwerp", "own-design"],
  ["stolperbeats", "Stolperbeats", "Making Sound Machines", "trigger-seq"],
  ["ubursts", "µBurst", "", "granular freeze looper delay", {}, "Clouds / Parasites"],
  ["ensemble-osc", "Ensemble Oscillator", "4ms", "oscillator"],
  ["pizza", "Pizza", "Bastl", "complex-osc oscillator"],
  ["black-hole-dsp2", "Black Hole DSP2", "Erica Synths", "delay reverb pitch-shift"],
  ["ssg", "Steady State Gate", "SSF", "", {}, undefined, "Tags: TODO"],
  ["addac215", "ADDAC215 Dual S&H+", "ADDAC System", "sample-hold random"],
  ["rits-qpm", "QPM", "Rides in the Storm", "", {}, undefined, "Tags: TODO"],
  ["patch-init", "Patch.Init", "Electrosmith", "filter programmable", {}, undefined, "Nu als DJ-filter"],
  ["cockpit-2", "Cockpit 2", "Bastl", "mixer output"],
  ["mixup", "Mixup", "", "mixer"],
  ["source-denergie", "Source d'Énergie", "Eowave", "power"],
];
const modules = rows.map(([id, name, brand, tags, io = {}, firmware, notes, status = "owned"]) => ({
  id, name, brand, hp: 0, power: { p12: 0, m12: 0 }, status,
  tags: tags ? tags.split(" ") : [],
  io: { audioIn: 0, audioOut: 0, cvIn: 0, cvOut: 0, gateIn: 0, gateOut: 0, stereo: false, ...io },
  ...(firmware ? { firmware } : {}),
  notes: ["HP, stroom en I/O nog controleren.", notes].filter(Boolean).join(" "),
}));
const tags = [
  { group: "Bron", tags: ["oscillator", "complex-osc", "noise", "drum-voice", "kick", "snare", "hihat", "cymbal", "sampler"] },
  { group: "Bewerking", tags: ["filter", "vca", "gate", "distortion", "wavefolder"] },
  { group: "Ruimte/tijd", tags: ["delay", "reverb", "granular", "freeze", "looper", "recorder", "slicer", "pitch-shift"] },
  { group: "Modulatie", tags: ["lfo", "envelope", "envelope-follower", "random", "sample-hold", "quantizer"] },
  { group: "Timing", tags: ["clock", "clock-div", "euclidean", "trigger-seq", "cv-seq", "transient-detect"] },
  { group: "Routing", tags: ["mixer", "output", "input", "line-in", "mult", "utility", "power"] },
  { group: "Overig", tags: ["texture", "programmable"] },
];
const chains = [{
  id: "gitaar-loop-beat", name: "Gitaar → loop → beat", favorite: true,
  steps: [
    { role: "line-in", moduleId: "bitbox-mk2" },
    { role: "looper", moduleId: "bitbox-mk2" },
    { role: "envelope-follower", note: "of transient-detect; triggert de drums uit de gitaar" },
    { role: "drum-voice", moduleId: "kickforce2000" },
    { role: "granular", moduleId: "versio-granulita" },
    { role: "output", moduleId: "cockpit-2" },
  ],
}];
const cases = [{
  id: "gitaarcase", name: "Gitaarcase", hp: 84, rows: 1, power: { p12: 0, m12: 0 },
  chainIds: ["gitaar-loop-beat"],
}];
const w = (f, d) => writeFileSync(new URL(`../data/${f}.json`, import.meta.url), JSON.stringify(d, null, 2) + "\n");
w("modules", modules); w("tags", tags); w("chains", chains); w("cases", cases);
