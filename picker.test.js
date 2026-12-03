const test = require("node:test");
const assert = require("node:assert");
const P = require("./picker.js");
const {CATALOGUE} = require("./catalogue.js");

test("picker_has_every_curated_skill_with_its_recharge", () => {
  for (const list of Object.values(CATALOGUE)) for (const s of list) {
    const e = P.find(s.ids[0]);
    assert.ok(e, s.name);
    assert.strictEqual(e.recharge_ms, s.recharge_ms, s.name);
    assert.ok(e.common, s.name);
  }
});

test("picker_skills_have_icons_and_unique_ids", () => {
  const ids = new Set();
  for (const e of P.all()) {
    for (const id of e.ids) { assert.ok(!ids.has(id), `${e.name} ${id}`); ids.add(id); }
    assert.ok(e.ids.length >= 1 && e.ids.length <= 4);
  }
  assert.ok(P.all().filter(e => e.icon).length > 800);
  assert.match(P.iconOf(10187), /^https:\/\/render\.guildwars2\.com\/file\//);
});

test("picker_search_ranks_name_starts_first", () => {
  const r = P.search("veil");
  assert.strictEqual(r[0].name, "Veil");
  assert.ok(P.search("well").slice(0, 4).every(e => /^Well/.test(e.name) || e.name === "Gravity Well"));
});

test("picker_search_by_word_spec_profession_and_id", () => {
  assert.ok(P.search("gravity").some(e => e.name === "Gravity Well"));
  assert.ok(P.search("scourge").every(e => e.spec === "Scourge" || /scourge/i.test(e.name)));
  assert.ok(P.search("scourge").length > 0);
  assert.ok(P.search("necro well").every(e => e.prof === "Necromancer"));
  assert.deepStrictEqual(P.search("42355").map(e => e.name), ["Ghastly Breach"]);
  assert.deepStrictEqual(P.search("  "), []);
  assert.deepStrictEqual(P.search("zzzzqq"), []);
  assert.ok(P.search("a").length <= P.MAX_RESULTS);
});

test("picker_search_ignores_quotes", () => {
  assert.ok(P.search("stand your").some(e => e.name === "\"Stand Your Ground!\""));
});

test("picker_search_limits_to_a_profession", () => {
  assert.ok(P.search("signet", "Mesmer").every(e => e.prof === "Mesmer"));
});

test("picker_of_prof_lists_common_first", () => {
  const l = P.ofProf("Mesmer");
  const firstOther = l.findIndex(e => !e.common);
  assert.ok(firstOther > 0 && l.slice(firstOther).every(e => !e.common));
  assert.ok(P.ofProf("Mesmer", true).every(e => e.common));
});
