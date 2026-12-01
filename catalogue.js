// Squad Cooldowns: known big cooldowns per profession for the Rows editor's "By profession" list
// (data only). It holds every default skill plus WvW staples; check it with `node dev/bake.js`.
// Needs skills.js loaded first in a page. Sets `sqcdCatalogue`; under node it is the export.
(function (root) {
  "use strict";

  const skills = typeof module !== "undefined" && module.exports ? require("./skills.js") : root.sqcdSkills;
  const sk = (ids, name, prof, s) => ({ids, name, prof, recharge_ms: s * 1000});

  const EXTRA = [
    sk([9153], "\"Stand Your Ground!\"", "Guardian", 24),
    sk([9253], "Hallowed Ground", "Guardian", 36),
    sk([9251], "Wall of Reflection", "Guardian", 20),
    sk([9187, 31159], "Purging Flames", "Guardian", 20),
    sk([30273, 68686], "Dragon's Maw", "Guardian", 40),
    sk([14419, 14569], "Battle Standard", "Warrior", 120),  // WvW split
    sk([30101], "Bulwark Gyro", "Engineer", 30),  // WvW split
    sk([5868], "Supply Crate", "Engineer", 90),  // WvW split
    sk([5832], "Elixir X", "Engineer", 60),
    sk([12569, 69300], "Spirit of Nature", "Ranger", 120),  // WvW split
    sk([12580], "Entangle", "Ranger", 48),  // WvW split
    sk([34309], "\"Search and Rescue!\"", "Ranger", 48),
    sk([13117], "Shadow Refuge", "Thief", 40),  // WvW split
    sk([13132], "Basilisk Venom", "Thief", 40),
    sk([13065], "Smoke Screen", "Thief", 45),  // WvW split
    sk([5501], "Meteor Shower", "Elementalist", 30),
    sk([5671], "Static Field", "Elementalist", 30),
    sk([29968], "\"Rebound!\"", "Elementalist", 75),
    sk([10236], "Signet of Inspiration", "Mesmer", 30),  // WvW split
    sk([10549], "Plaguelands", "Necromancer", 90),
    sk([10611, 24544], "Signet of Undeath", "Necromancer", 75),
    sk([41294, 42836], "Citadel Bombardment", "Revenant", 15),
    sk([28516, 50383], "Inspiring Reinforcement", "Revenant", 15),  // WvW split
  ];

  const PROFESSIONS = ["Guardian", "Warrior", "Engineer", "Ranger", "Thief", "Elementalist", "Mesmer",
    "Necromancer", "Revenant"];
  const CATALOGUE = {};
  for (const p of PROFESSIONS) CATALOGUE[p] = [];
  for (const r of skills.DEFAULT_ROWS) for (const s of r.skills) CATALOGUE[s.prof].push(Object.assign({}, s, {ids: [...s.ids]}));
  for (const s of EXTRA) CATALOGUE[s.prof].push(s);
  for (const p of PROFESSIONS) CATALOGUE[p].sort((a, b) => a.name.replace(/"/g, "").localeCompare(b.name.replace(/"/g, "")));

  const api = {CATALOGUE, PROFESSIONS};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.sqcdCatalogue = api;
})(typeof window !== "undefined" ? window : globalThis);
