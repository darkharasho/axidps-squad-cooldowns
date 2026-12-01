const test = require("node:test");
const assert = require("node:assert");

const validSkill = (s, prof) => {
  assert.ok(Array.isArray(s.ids) && s.ids.length >= 1 && s.ids.every(Number.isInteger), `ids of ${s.name}`);
  assert.ok(s.recharge_ms > 0, `recharge of ${s.name}`);
  assert.ok(s.name && s.prof, `name and prof of ${JSON.stringify(s)}`);
  if (prof) assert.strictEqual(s.prof, prof, `${s.name} filed under ${prof}`);
};

test("defaults_are_valid", () => {
  const {ROW_NAMES, DEFAULT_ROWS} = require("./skills.js");
  assert.deepStrictEqual(DEFAULT_ROWS.map(r => r.label), ["Veil", "Portal", "Bubble", "Wells", "Pulls", "Breach"]);
  assert.deepStrictEqual(ROW_NAMES, ["Veil", "Portal", "Bubble", "Wells", "Pulls", "Breach", "Stability", "Barrier",
    "Resistance", "Custom 1", "Custom 2", "Custom 3"]);
  for (const r of DEFAULT_ROWS) {
    assert.ok(ROW_NAMES.includes(r.label));
    assert.strictEqual(r.show, true);
    assert.ok(r.skills.length >= 1 && r.skills.length <= 8);
    for (const s of r.skills) validSkill(s);
  }
});

test("catalogue_is_valid", () => {
  const {CATALOGUE} = require("./catalogue.js");
  const profs = ["Guardian", "Warrior", "Engineer", "Ranger", "Thief", "Elementalist", "Mesmer", "Necromancer", "Revenant"];
  assert.deepStrictEqual(Object.keys(CATALOGUE).sort(), [...profs].sort());
  for (const [prof, list] of Object.entries(CATALOGUE)) {
    assert.ok(list.length >= 1, `${prof} has entries`);
    for (const s of list) validSkill(s, prof);
  }
});

test("catalogue_contains_defaults", () => {
  const {DEFAULT_ROWS} = require("./skills.js");
  const {CATALOGUE} = require("./catalogue.js");
  for (const r of DEFAULT_ROWS) for (const s of r.skills)
    assert.ok((CATALOGUE[s.prof] || []).some(c => c.ids.includes(s.ids[0])), `${s.name} in catalogue`);
});
