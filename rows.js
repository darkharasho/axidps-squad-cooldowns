// Squad Cooldowns: the player's rows (pure, tested with node). Row editing for the Rows editor,
// `normalize` for anything read from settings or the channel, and the "Seen in squad" counter.
// Needs skills.js loaded first in a page. Sets `sqcdRows`; under node it is the module's export.
(function (root) {
  "use strict";

  const {ROW_NAMES, DEFAULT_ROWS} = typeof module !== "undefined" && module.exports ? require("./skills.js") : root.sqcdSkills;

  const CHANNEL = "darkharasho.squad-cooldowns.rows";
  const MAX_ROWS = 12, MAX_SKILLS = 8, MAX_RECHARGE_MS = 600000;
  const MAX_IDS = 4, MAX_NAME = 60, MAX_LABEL = 24;

  const clamp = ms => Math.min(MAX_RECHARGE_MS, Math.max(0, Math.round(ms)));
  const str = x => typeof x === "string" ? x.slice(0, MAX_NAME) : "";
  // A row's name as typed: trimmed, spaces collapsed, at most MAX_LABEL characters; null when empty.
  const cleanLabel = x => {
    const t = typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, MAX_LABEL).trim() : "";
    return t || null;
  };
  // Names compare without case, so "veil" and "Veil" aren't two rows.
  const same = (a, b) => a !== null && b !== null && a.toLowerCase() === b.toLowerCase();
  const copy = rows => rows.map(r => ({label: r.label, show: r.show, skills: r.skills.map(s => ({...s, ids: [...s.ids]}))}));

  function cleanSkill(s) {
    if (!s || typeof s !== "object" || !Array.isArray(s.ids)) return null;
    const ids = s.ids.filter(Number.isInteger).slice(0, MAX_IDS);
    if (!ids.length) return null;
    const ms = typeof s.recharge_ms === "number" && Number.isFinite(s.recharge_ms) ? clamp(s.recharge_ms) : 0;
    return {ids, name: str(s.name), prof: str(s.prof), recharge_ms: ms};
  }

  // Rows from settings or the channel, cleaned to the shape and limits; null when it isn't a list.
  function normalize(x) {
    if (!Array.isArray(x)) return null;
    const out = [];
    for (const r of x) {
      if (out.length >= MAX_ROWS) break;
      if (!r || typeof r !== "object" || Array.isArray(r)) continue;
      const skills = (Array.isArray(r.skills) ? r.skills : []).map(cleanSkill).filter(Boolean).slice(0, MAX_SKILLS);
      const label = cleanLabel(r.label);
      out.push({label: label && !out.some(o => same(o.label, label)) ? label : null, show: typeof r.show === "boolean" ? r.show : true, skills});
    }
    return out;
  }

  const defaults = () => copy(DEFAULT_ROWS);
  const labelOf = row => row.label || (row.skills[0] && row.skills[0].name) || "New row";
  // The suggested names no row uses yet (any name can be typed).
  const freeLabels = rows => ROW_NAMES.filter(n => !rows.some(r => same(r.label, n)));
  const taken = (rows, label, except) => rows.some((r, k) => k !== except && same(r.label, label));

  // Every op returns a new list (or the same list when it refuses) and never changes its input.
  const at = (rows, i, f) => {
    if (!rows[i]) return rows;
    const out = copy(rows);
    const r = f(out[i], out);
    return r === false ? rows : out;
  };

  function addRow(rows, label) {
    if (rows.length >= MAX_ROWS) return rows;
    const l = cleanLabel(label);
    return [...copy(rows), {label: l && !taken(rows, l) ? l : null, show: true, skills: []}];
  }
  const removeRow = (rows, i) => rows[i] ? copy(rows).filter((_, k) => k !== i) : rows;
  function moveRow(rows, i, dir) {
    const j = i + dir;
    if (!rows[i] || !rows[j]) return rows;
    const out = copy(rows);
    [out[i], out[j]] = [out[j], out[i]];
    return out;
  }
  const toggleRow = (rows, i) => at(rows, i, r => { r.show = !r.show; });
  // Any name (cleanLabel), or null for the first skill's name; refused when another row has it.
  const setLabel = (rows, i, label) => at(rows, i, r => {
    const l = cleanLabel(label);
    if (l && taken(rows, l, i)) return false;
    if (l === r.label) return false;
    r.label = l;
  });

  const addSkill = (rows, i, skill) => at(rows, i, r => {
    const s = cleanSkill(skill);
    if (!s || r.skills.length >= MAX_SKILLS) return false;
    if (r.skills.some(o => o.ids.some(id => s.ids.includes(id)))) return false;
    r.skills.push(s);
  });
  const removeSkill = (rows, i, j) => at(rows, i, r => {
    if (!r.skills[j]) return false;
    r.skills.splice(j, 1);
  });
  const adjust = (rows, i, j, deltaMs) => at(rows, i, r => {
    if (!r.skills[j]) return false;
    r.skills[j].recharge_ms = clamp(r.skills[j].recharge_ms + deltaMs);
  });

  // A /v2/skills entry's recharge in ms; 0 when it has none.
  function rechargeFrom(apiSkill) {
    const f = apiSkill && Array.isArray(apiSkill.facts) ? apiSkill.facts.find(x => x && x.type === "Recharge") : null;
    return f && typeof f.value === "number" ? clamp(f.value * 1000) : 0;
  }

  // Counts the skills squad mates cast this session, for "Seen in squad".
  function createSeen() {
    const bySkill = new Map();    // id -> {id, name, spec, count}
    const specOf = new Map();     // account -> spec
    return {
      squad(feed) {
        specOf.clear();
        for (const m of feed && Array.isArray(feed.members) ? feed.members : [])
          if (m && m.account) specOf.set(m.account, typeof m.spec === "string" ? m.spec : "");
      },
      push(batch) {
        if (!batch || typeof batch !== "object" || !Array.isArray(batch.events)) return;
        const agents = batch.agents || {}, names = batch.skills || {};
        for (const e of batch.events) {
          if (!e || e.type !== "cast" || !Number.isInteger(e.skill)) continue;
          const a = agents[e.src];
          if (!a || a.kind !== "squad") continue;
          let s = bySkill.get(e.skill);
          if (!s) { s = {id: e.skill, name: "", spec: "", count: 0}; bySkill.set(e.skill, s); }
          s.count++;
          const n = names[e.skill];
          if (typeof n === "string" && n) s.name = n.slice(0, MAX_NAME);
          const spec = specOf.get(a.account);
          if (spec) s.spec = spec;
        }
      },
      // Skills not already in a row, most cast first.
      list(rows) {
        const used = new Set(rows.flatMap(r => r.skills.flatMap(s => s.ids)));
        return [...bySkill.values()].filter(s => !used.has(s.id))
          .sort((a, b) => b.count - a.count || a.id - b.id).map(s => ({...s}));
      },
    };
  }

  const api = {CHANNEL, MAX_LABEL, cleanLabel, MAX_ROWS, MAX_SKILLS, MAX_RECHARGE_MS, normalize, defaults, labelOf, freeLabels,
    addRow, removeRow, moveRow, toggleRow, setLabel, addSkill, removeSkill, adjust, rechargeFrom, createSeen};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.sqcdRows = api;
})(typeof window !== "undefined" ? window : globalThis);
