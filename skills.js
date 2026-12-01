// Squad Cooldowns: the row names a player can pick and the rows the board starts with (data only).
// Ids and recharge times come from api.guildwars2.com/v2/skills; check them with `node dev/bake.js`.
// Loaded in a page it sets `sqcdSkills`; under node it is the module's export.
(function (root) {
  "use strict";

  const ROW_NAMES = ["Veil", "Portal", "Bubble", "Wells", "Pulls", "Breach", "Stability", "Barrier",
    "Resistance", "Custom 1", "Custom 2", "Custom 3"];

  const sk = (ids, name, prof, s) => ({ids, name, prof, recharge_ms: s * 1000});

  const DEFAULT_ROWS = [
    {label: "Veil", show: true, skills: [
      sk([10187, 50414], "Veil", "Mesmer", 72),  // WvW split
      sk([10245], "Mass Invisibility", "Mesmer", 60)]},  // WvW split
    {label: "Portal", show: true, skills: [
      sk([10197], "Portal Entre", "Mesmer", 72)]},
    {label: "Bubble", show: true, skills: [
      sk([45333], "Winds of Disenchantment", "Warrior", 90)]},
    {label: "Wells", show: true, skills: [
      sk([10545, 10671], "Well of Corruption", "Necromancer", 40),  // WvW split
      sk([10546, 10674], "Well of Suffering", "Necromancer", 30),  // WvW split
      sk([10607, 10672], "Well of Darkness", "Necromancer", 35),  // WvW split
      sk([30359], "Gravity Well", "Mesmer", 60)]},
    {label: "Pulls", show: true, skills: [
      sk([10620], "Spectral Grasp", "Necromancer", 35),
      sk([29740], "Grasping Darkness", "Necromancer", 30),  // WvW split
      sk([9147], "Binding Blade", "Guardian", 25),
      sk([10186], "Temporal Curtain", "Mesmer", 25),
      sk([12638], "Path of Scars", "Ranger", 15)]},
    {label: "Breach", show: true, skills: [
      sk([42355], "Ghastly Breach", "Necromancer", 72)]},  // WvW split
  ];

  const api = {ROW_NAMES, DEFAULT_ROWS};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.sqcdSkills = api;
})(typeof window !== "undefined" ? window : globalThis);
