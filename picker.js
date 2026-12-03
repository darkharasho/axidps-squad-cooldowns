// Squad Cooldowns: the Rows editor's skill picker (pure, tested with node). One list of every skill
// it can add (allskills.js, with the curated recharge times of skills.js and catalogue.js in place
// of the API's), its search, and each skill's icon.
// Needs skills.js, catalogue.js and allskills.js loaded first in a page. Sets `sqcdPicker`; under
// node it is the module's export.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const ALL = node ? require("./allskills.js") : root.sqcdAllSkills;
  const {CATALOGUE} = node ? require("./catalogue.js") : root.sqcdCatalogue;

  const MAX_RESULTS = 40;

  // Every skill once: {ids, name, prof, spec, slot, recharge_ms, icon, common}. `common`: one of
  // the curated big cooldowns (its recharge is the WvW one).
  function build() {
    const curated = new Map();
    for (const list of Object.values(CATALOGUE)) for (const s of list) for (const id of s.ids) curated.set(id, s);
    const out = [], seen = new Set();
    for (const [ids, name, p, spec, slot, rc, icon] of ALL.LIST) {
      const c = ids.map(id => curated.get(id)).find(Boolean);
      const e = {ids: c ? [...new Set(c.ids.concat(ids))].slice(0, 4) : ids.slice(), name, prof: ALL.PROFESSIONS[p], spec,
        slot: ALL.SLOTS[slot], recharge_ms: c ? c.recharge_ms : Math.round(rc * 1000), icon: ALL.RENDER + icon, common: !!c};
      for (const id of e.ids) seen.add(id);
      out.push(e);
    }
    // A curated skill the API list didn't have (a split id, say) still shows, without an icon.
    for (const list of Object.values(CATALOGUE)) for (const s of list) {
      if (s.ids.some(id => seen.has(id))) continue;
      for (const id of s.ids) seen.add(id);
      out.push({ids: s.ids.slice(), name: s.name, prof: s.prof, spec: "", slot: "", recharge_ms: s.recharge_ms, icon: "", common: true});
    }
    return out;
  }

  let entries = null;
  const all = () => entries || (entries = build());
  let byId = null;
  function find(id) {
    if (!byId) { byId = new Map(); for (const e of all()) for (const i of e.ids) byId.set(i, e); }
    return byId.get(id) || null;
  }
  const iconOf = id => { const e = find(id); return e ? e.icon : ""; };

  const fold = s => String(s).toLowerCase().replace(/["'!]/g, "");

  // How well `e` matches the words `q` (lower case): lower is better, null for no match.
  function score(e, words) {
    const name = fold(e.name), rest = fold(e.spec + " " + e.prof + " " + e.slot);
    let worst = 0;
    for (const w of words) {
      let s;
      if (name.startsWith(w)) s = 0;
      else if (name.split(/[\s-]+/).some(p => p.startsWith(w))) s = 1;
      else if (name.includes(w)) s = 2;
      else if (rest.split(/\s+/).some(p => p.startsWith(w))) s = 3;
      else return null;
      worst = Math.max(worst, s);
    }
    return worst;
  }

  // The skills matching `query`, best first (at most MAX_RESULTS): by name, else by elite spec,
  // profession or slot; a number finds that skill id. `prof` limits it to one profession.
  function search(query, prof) {
    const q = fold(query).trim();
    if (!q) return [];
    if (/^\d+$/.test(q)) { const e = find(Number(q)); return e ? [e] : []; }
    const words = q.split(/\s+/);
    const hits = [];
    for (const e of all()) {
      if (prof && e.prof !== prof) continue;
      const s = score(e, words);
      if (s !== null) hits.push([s, e]);
    }
    hits.sort((a, b) => a[0] - b[0] || b[1].common - a[1].common ||
      fold(a[1].name).localeCompare(fold(b[1].name)));
    return hits.slice(0, MAX_RESULTS).map(h => h[1]);
  }

  // One profession's skills: the common ones first, then by slot as the API lists them.
  const ofProf = (prof, commonOnly) => all().filter(e => e.prof === prof && (!commonOnly || e.common))
    .sort((a, b) => b.common - a.common || 0);

  const api = {MAX_RESULTS, all, find, iconOf, search, ofProf, PROFESSIONS: ALL.PROFESSIONS};
  if (node) module.exports = api;
  else root.sqcdPicker = api;
})(typeof window !== "undefined" ? window : globalThis);
