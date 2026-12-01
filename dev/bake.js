// Checks the recharge times in skills.js and catalogue.js against the GW2 API, and flags skills
// whose wiki page lists a different recharge in WvW. Prints a report; edits nothing.
// Usage: node dev/bake.js   (needs Node 18+ for fetch)
"use strict";
const {DEFAULT_ROWS} = require("../skills.js");
const {CATALOGUE} = require("../catalogue.js");

const UA = {"User-Agent": "axidps-dev"};
const get = async url => {
  const r = await fetch(url, {headers: UA});
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
};

// Every skill once, keyed by its first id.
function allSkills() {
  const out = new Map();
  for (const r of DEFAULT_ROWS) for (const s of r.skills) out.set(s.ids[0], s);
  for (const list of Object.values(CATALOGUE)) for (const s of list) if (!out.has(s.ids[0])) out.set(s.ids[0], s);
  return [...out.values()];
}

// The WvW recharge from a skill page's wikitext, or null when it has no split.
function wvwRecharge(text) {
  const m = /\|\s*recharge\s*wvw\s*=\s*([\d.]+)/i.exec(text) || /\|\s*wvw\s*recharge\s*=\s*([\d.]+)/i.exec(text);
  return m ? Number(m[1]) : null;
}

async function main() {
  const skills = allSkills();
  const ids = [...new Set(skills.flatMap(s => s.ids))];
  const api = new Map();
  for (let i = 0; i < ids.length; i += 150)
    for (const s of await get(`https://api.guildwars2.com/v2/skills?ids=${ids.slice(i, i + 150).join(",")}`)) api.set(s.id, s);
  let bad = 0;
  for (const s of skills) {
    const notes = [];
    for (const id of s.ids) {
      const a = api.get(id);
      if (!a) { notes.push(`MISSING id=${id}`); continue; }
      const f = (a.facts || []).find(x => x.type === "Recharge");
      const sec = f ? f.value : null;
      if (sec !== null && sec * 1000 !== s.recharge_ms) notes.push(`MISMATCH api=${sec} id=${id}`);
    }
    try {
      const page = s.name.replace(/^"|"$/g, "").replace(/ /g, "_");
      const w = await get(`https://wiki.guildwars2.com/api.php?action=parse&format=json&prop=wikitext&redirects=1&page=${encodeURIComponent(s.name.replace(/ /g, "_"))}`)
        .catch(() => get(`https://wiki.guildwars2.com/api.php?action=parse&format=json&prop=wikitext&redirects=1&page=${encodeURIComponent(page)}`));
      const wv = wvwRecharge((w.parse && w.parse.wikitext && w.parse.wikitext["*"]) || "");
      if (wv !== null) notes.push(`WVW SPLIT wvw=${wv}${wv * 1000 === s.recharge_ms ? " (used)" : ""}`);
    } catch (e) { notes.push(`WIKI ERROR ${e.message}`); }
    const mismatch = notes.some(n => n.startsWith("MISMATCH") || n.startsWith("MISSING"));
    const split = notes.find(n => n.startsWith("WVW SPLIT"));
    // A skill using its WvW value differs from the API on purpose.
    const realBad = mismatch && !(split && split.endsWith("(used)"));
    if (realBad) bad++;
    console.log(`${s.name.padEnd(28)} ${(s.recharge_ms / 1000 + " s").padEnd(6)} ${notes.length ? notes.join("; ") : "ok"}`);
  }
  console.log(bad ? `\n${bad} skill(s) need fixing` : "\nno MISMATCH");
  process.exitCode = bad ? 1 : 0;
}
main().catch(e => { console.error(e); process.exitCode = 2; });
