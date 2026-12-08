import { h, icon } from "../dom";
import type { Tag } from "../types";
import { deleteTag, moveTag, parseTags, renameTag, tagCounts } from "../logic";
import { commit, state } from "../state";
import { groupColor, tagColor } from "../ui/panel";
import { draggable, dropZone, type Payload } from "../ui/drag";
import { closePopover, popover, toast } from "../ui/overlay";

export function viewFunctions(): HTMLElement {
  const D = state.data;
  const counts = tagCounts(D);
  const grouped = new Set(D.tags.flatMap((g) => g.tags));
  const loose = [...counts.keys()].filter((t) => !grouped.has(t)).sort();

  const tagEl = (t: Tag, group: string | null) => {
    const c = counts.get(t) ?? { modules: 0, roles: 0 };
    const el = h("button", { class: `fchip ${c.modules ? "" : "unused"}`, style: { "--c": tagColor(t) } as any,
      onclick: (e: Event) => tagMenu(e.currentTarget as HTMLElement, t) },
      h("i"), t, h("b", {}, c.modules));
    draggable(el, () => ({ kind: "tag", tag: t, group }));
    dropZone(el, {
      accepts: (p) => p.kind === "tag" && p.tag !== t,
      over: (info, z) => {
        const r = z.getBoundingClientRect();
        const before = info.x < r.left + r.width / 2;
        z.classList.toggle("ins-before", before); z.classList.toggle("ins-after", !before);
      },
      leave: (z) => z.classList.remove("ins-before", "ins-after"),
      drop: (info, z) => {
        const p = info.payload as Extract<Payload, { kind: "tag" }>;
        if (!group) { moveTag(D, p.tag, null); commit(`${p.tag} uit groep`, "tags"); return; }
        const r = z.getBoundingClientRect();
        moveTag(D, p.tag, group);
        const g = D.tags.find((x) => x.group === group)!;
        g.tags = g.tags.filter((x) => x !== p.tag);
        let idx = g.tags.indexOf(t) + (info.x < r.left + r.width / 2 ? 0 : 1);
        g.tags.splice(idx, 0, p.tag);
        commit(`${p.tag} verplaatst`, "tags");
      },
    });
    return el;
  };

  const groupCard = (gi: number | null) => {
    const g = gi === null ? null : D.tags[gi];
    const tags = g ? g.tags : loose;
    const color = gi === null ? "#8d9099" : groupColor(gi);
    const card = h("div", { class: "fgroup", style: { "--c": color } as any },
      h("div", { class: "fg-head" },
        h("i", { class: "fg-dot" }),
        g ? h("input", { class: "fg-name", value: g.group, onchange: (e: Event) => {
          const v = (e.target as HTMLInputElement).value.trim();
          if (!v || D.tags.some((x) => x !== g && x.group === v)) { (e.target as HTMLInputElement).value = g.group; return; }
          g.group = v; commit("Groep hernoemd", "tags");
        } }) : h("span", { class: "fg-name" }, "Zonder groep"),
        h("span", { class: "fg-count" }, tags.length),
        g && !g.tags.length && h("button", { class: "icon-btn xs", title: "Lege groep verwijderen", onclick: () => {
          D.tags.splice(gi!, 1); commit("Groep verwijderd", "tags");
        } }, icon("x", 12)),
      ),
      h("div", { class: "fg-tags" }, tags.map((t) => tagEl(t, g?.group ?? null)),
        !tags.length && h("span", { class: "hint" }, "Sleep functies hierheen")),
      g && h("input", { class: "fg-add", placeholder: "+ functie", onkeydown: (e: KeyboardEvent) => {
        if (e.key !== "Enter") return;
        const ts = parseTags((e.target as HTMLInputElement).value).filter((t) => !counts.has(t));
        if (!ts.length) { (e.target as HTMLInputElement).value = ""; return; }
        g.tags.push(...ts);
        commit(`${ts.join(", ")} toegevoegd`, "tags");
        requestAnimationFrame(() => document.querySelectorAll<HTMLInputElement>(".fg-add")[gi!]?.focus());
      } }),
    );
    return dropZone(card, {
      accepts: (p) => p.kind === "tag" && p.group !== (g?.group ?? null),
      drop: (info) => {
        const p = info.payload as Extract<Payload, { kind: "tag" }>;
        moveTag(D, p.tag, g?.group ?? null);
        commit(`${p.tag} → ${g?.group ?? "zonder groep"}`, "tags");
      },
    });
  };

  return h("div", { class: "functions-view" },
    h("div", { class: "fv-head" },
      h("div", {},
        h("h2", {}, "Functies"),
        h("p", { class: "hint" }, "De woorden waarmee je zoekt en chains bouwt. Sleep om te groeperen, klik om te hernoemen of samen te voegen. Het getal is het aantal modules.")),
      h("button", { class: "btn", onclick: () => {
        let n = 1; while (D.tags.some((g) => g.group === `Groep ${n}`)) n++;
        D.tags.push({ group: `Groep ${n}`, tags: [] });
        commit("Groep toegevoegd", "tags");
        requestAnimationFrame(() => { const all = document.querySelectorAll<HTMLInputElement>(".fg-name"); const last = all[D.tags.length - 1]; last?.focus(); last?.select(); });
      } }, icon("plus"), "Groep")),
    h("div", { class: "fgrid" }, D.tags.map((_, i) => groupCard(i)), loose.length > 0 && groupCard(null)),
  );
}

function tagMenu(anchor: HTMLElement, t: Tag) {
  const D = state.data;
  const mods = D.modules.filter((m) => m.tags.includes(t));
  const roles = D.chains.filter((c) => c.steps.some((s) => s.role === t));
  const input = h("input", { class: "pk-input", value: t });
  const doRename = () => {
    const to = parseTags(input.value)[0];
    closePopover();
    if (!to || to === t) return;
    const merge = tagCounts(D).has(to);
    renameTag(D, t, to);
    commit(merge ? `${t} samengevoegd met ${to}` : `${t} → ${to}`, "tags", "modules", "chains");
    toast(merge ? `“${t}” samengevoegd met “${to}”` : `Hernoemd naar “${to}”`, { undo: true });
  };
  input.addEventListener("keydown", (e) => e.key === "Enter" && doRename());
  popover(anchor, h("div", { class: "tagmenu" },
    h("div", { class: "sd-label" }, "Naam (bestaande naam = samenvoegen)"),
    h("div", { class: "row" }, input, h("button", { class: "btn sm primary", onclick: doRename }, "OK")),
    h("div", { class: "sd-label" }, `${mods.length} module(s)`),
    h("div", { class: "tm-list" }, mods.length ? mods.map((m) => h("span", {}, m.name)) : h("span", { class: "muted" }, "geen")),
    roles.length > 0 && [h("div", { class: "sd-label" }, "Gebruikt in chains"), h("div", { class: "tm-list" }, roles.map((c) => h("span", {}, c.name)))],
    h("button", { class: "btn ghost danger sm", onclick: () => {
      closePopover();
      deleteTag(D, t);
      D.chains.forEach((c) => c.steps.forEach((s) => s.role === t && (s.role = "")));
      commit(`Functie ${t} verwijderd`, "tags", "modules", "chains");
      toast(`Functie “${t}” verwijderd`, { undo: true });
    } }, icon("trash", 14), "Verwijderen"),
  ), { width: 300 });
  input.select();
}
