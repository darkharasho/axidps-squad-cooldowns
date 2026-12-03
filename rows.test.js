const test = require("node:test");
const assert = require("node:assert");
const R = require("./rows.js");

const clone = x => JSON.parse(JSON.stringify(x));
const S = (id, name = "s" + id, recharge_ms = 25000) => ({ids: [id], name, prof: "Mesmer", recharge_ms});

test("constants", () => {
  assert.strictEqual(R.CHANNEL, "darkharasho.squad-cooldowns.rows");
  assert.deepStrictEqual([R.MAX_ROWS, R.MAX_SKILLS, R.MAX_RECHARGE_MS], [12, 8, 600000]);
});

test("normalize_rejects_junk", () => {
  assert.strictEqual(R.normalize("x"), null);
  assert.strictEqual(R.normalize({rows: []}), null);
  assert.strictEqual(R.normalize(null), null);
  const big = Array.from({length: 20}, () => ({label: "Veil", show: true, skills: [{ids: [1], name: "a", prof: "Mesmer", recharge_ms: 1000}]}));
  assert.strictEqual(R.normalize(big).length, 12);
  const r = R.normalize([{label: "Nope", show: "yes", skills: [{ids: ["x", 5], name: "n".repeat(500), prof: 3, recharge_ms: -4},
    {ids: [], name: "e", prof: "M", recharge_ms: 1}, ...Array(10).fill({ids: [7], name: "s", prof: "M", recharge_ms: 999999})]}]);
  assert.strictEqual(r[0].label, "Nope", "any name is kept");
  assert.strictEqual(r[0].show, true);
  assert.deepStrictEqual(R.normalize(big).map(x => x.label).slice(0, 2), ["Veil", null], "a name only once");
  assert.deepStrictEqual(r[0].skills[0].ids, [5]);
  assert.strictEqual(r[0].skills[0].name.length, 60);
  assert.strictEqual(r[0].skills[0].prof, "");
  assert.strictEqual(r[0].skills[0].recharge_ms, 0);
  assert.strictEqual(r[0].skills.length, 8);
  assert.strictEqual(r[0].skills[1].recharge_ms, 600000);
  // Rows that aren't objects are dropped; a row with no skill list gets an empty one.
  assert.deepStrictEqual(R.normalize([5, null, {label: "Pulls"}]), [{label: "Pulls", show: true, skills: []}]);
  // Too many ids and non-numeric recharge.
  const r2 = R.normalize([{skills: [{ids: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], name: 9, recharge_ms: "30"}]}]);
  assert.strictEqual(r2[0].skills[0].ids.length, 4);
  assert.strictEqual(r2[0].skills[0].name, "");
  assert.strictEqual(r2[0].skills[0].recharge_ms, 0);
  // Fractions round to whole ms.
  assert.strictEqual(R.normalize([{skills: [{ids: [1], recharge_ms: 1000.6}]}])[0].skills[0].recharge_ms, 1001);
});

test("normalize_keeps_good_rows", () => {
  const d = R.defaults();
  assert.deepStrictEqual(R.normalize(clone(d)), d);
});

test("max_rows_fit_16kb", () => {
  const row = {label: "Custom 1", show: true, skills: Array.from({length: 8}, (_, j) =>
    ({ids: [100000 + j, 200000 + j, 300000 + j, 400000 + j], name: "x".repeat(60), prof: "Elementalist", recharge_ms: 600000}))};
  const rows = R.normalize(Array.from({length: 12}, () => row));
  assert.strictEqual(rows.length, 12);
  assert.ok(JSON.stringify({rows}).length < 16384, `${JSON.stringify({rows}).length} bytes`);
});

test("row_ops", () => {
  const d = R.defaults();
  const before = clone(d);
  const a = R.addRow(d, "Stability");
  assert.strictEqual(a.length, 7);
  assert.deepStrictEqual(a[6], {label: "Stability", show: true, skills: []});
  assert.strictEqual(R.addRow(d, null)[6].label, null);
  assert.strictEqual(R.addRow(d, "Veil")[6].label, null, "a used name isn't taken twice");
  assert.strictEqual(R.addRow(d, "Rezzers")[6].label, "Rezzers");
  let full = d;
  while (full.length < 12) full = R.addRow(full, null);
  assert.strictEqual(R.addRow(full, null), full, "refuses a 13th row");
  assert.deepStrictEqual(R.removeRow(d, 0).map(R.labelOf), ["Portal", "Bubble", "Wells", "Pulls", "Breach"]);
  assert.deepStrictEqual(R.moveRow(d, 1, -1).map(R.labelOf).slice(0, 2), ["Portal", "Veil"]);
  assert.deepStrictEqual(R.moveRow(d, 0, 1).map(R.labelOf).slice(0, 2), ["Portal", "Veil"]);
  assert.strictEqual(R.moveRow(d, 0, -1), d);
  assert.strictEqual(R.moveRow(d, 5, 1), d);
  assert.strictEqual(R.toggleRow(d, 2)[2].show, false);
  assert.strictEqual(R.toggleRow(R.toggleRow(d, 2), 2)[2].show, true);
  assert.strictEqual(R.setLabel(d, 0, "Stability")[0].label, "Stability");
  assert.strictEqual(R.setLabel(d, 0, null)[0].label, null);
  assert.strictEqual(R.setLabel(d, 0, "  Tag   bubbles ")[0].label, "Tag bubbles", "any name, tidied");
  assert.strictEqual(R.setLabel(d, 0, "x".repeat(40))[0].label.length, R.MAX_LABEL);
  assert.strictEqual(R.setLabel(d, 0, "   ")[0].label, null, "blank is the first skill's name");
  assert.strictEqual(R.setLabel(d, 0, "Portal"), d, "a name another row uses");
  assert.strictEqual(R.setLabel(d, 0, "portal"), d, "in any case");
  assert.strictEqual(R.setLabel(d, 0, "VEIL")[0].label, "VEIL", "its own name in another case");
  assert.strictEqual(R.setLabel(d, 0, "Veil"), d, "no change");
  const free = R.freeLabels(d);
  for (const n of ["Veil", "Portal", "Bubble", "Wells", "Pulls", "Breach"]) assert.ok(!free.includes(n));
  assert.ok(free.includes("Stability"));
  assert.strictEqual(R.labelOf({label: null, skills: [{name: "Veil"}]}), "Veil");
  assert.strictEqual(R.labelOf({label: null, skills: []}), "New row");
  assert.deepStrictEqual(d, before, "inputs never change");
});

test("skill_ops", () => {
  const rows = [{label: "Custom 1", show: true, skills: [S(1), S(2, "b", 0)]}];
  const before = clone(rows);
  const a = R.addSkill(rows, 0, S(3));
  assert.deepStrictEqual(a[0].skills.map(s => s.ids[0]), [1, 2, 3]);
  assert.strictEqual(R.addSkill(rows, 0, {ids: [9, 1], name: "dup", prof: "", recharge_ms: 1}), rows, "overlapping ids refused");
  let full = rows;
  for (let id = 10; full[0].skills.length < 8; id++) full = R.addSkill(full, 0, S(id));
  assert.strictEqual(R.addSkill(full, 0, S(99)), full, "refuses a 9th skill");
  assert.strictEqual(R.addSkill(rows, 0, {ids: []}), rows, "a skill without ids is refused");
  assert.deepStrictEqual(R.removeSkill(rows, 0, 0)[0].skills.map(s => s.ids[0]), [2]);
  assert.strictEqual(R.adjust(rows, 0, 0, 1000)[0].skills[0].recharge_ms, 26000);
  assert.strictEqual(R.adjust(rows, 0, 1, -1000)[0].skills[1].recharge_ms, 0);
  const top = [{label: null, show: true, skills: [S(1, "a", 599500)]}];
  assert.strictEqual(R.adjust(top, 0, 0, 1000)[0].skills[0].recharge_ms, 600000);
  assert.strictEqual(R.adjust(rows, 3, 0, 1000), rows, "a row that doesn't exist");
  assert.deepStrictEqual(rows, before, "inputs never change");
});

test("defaults_is_a_copy", () => {
  const a = R.defaults();
  a[0].skills[0].recharge_ms = 1;
  a[0].skills[0].ids.push(5);
  assert.notStrictEqual(R.defaults()[0].skills[0].recharge_ms, 1);
  assert.strictEqual(R.defaults()[0].skills[0].ids.includes(5), false);
});

test("recharge_from_api", () => {
  assert.strictEqual(R.rechargeFrom({facts: [{type: "Recharge", value: 30}]}), 30000);
  assert.strictEqual(R.rechargeFrom({facts: [{type: "Damage"}]}), 0);
  assert.strictEqual(R.rechargeFrom({}), 0);
  assert.strictEqual(R.rechargeFrom(null), 0);
  assert.strictEqual(R.rechargeFrom({facts: [{type: "Recharge", value: 0.5}]}), 500);
  assert.strictEqual(R.rechargeFrom({facts: [{type: "Recharge", value: 9000}]}), 600000);
});

test("seen_counts_squad_casts", () => {
  const seen = R.createSeen();
  seen.squad({members: [{account: ":A.1", spec: "Reaper", prof: 8}, {account: ":B.2", spec: "Chronomancer", prof: 7}]});
  const agents = {1: {kind: "squad", account: ":A.1"}, 2: {kind: "squad", account: ":B.2"}, 9: {kind: "player"}};
  const cast = (src, skill) => ({t: 1, type: "cast", src, dst: 0, skill});
  seen.push({agents, skills: {"29740": "Grasping Darkness", "10186": "Temporal Curtain", "555": "Foe"},
    events: [cast(1, 29740), cast(1, 29740), cast(1, 29740), cast(2, 10186), cast(9, 555),
      {t: 1, type: "strike", src: 1, dst: 9, skill: 777}]});
  assert.deepStrictEqual(seen.list([]), [
    {id: 29740, name: "Grasping Darkness", spec: "Reaper", count: 3},
    {id: 10186, name: "Temporal Curtain", spec: "Chronomancer", count: 1}]);
  assert.deepStrictEqual(seen.list(R.defaults()), []);
  // Unnamed casts still count, and a later name fills in; junk batches are ignored.
  seen.push({agents, skills: {}, events: [cast(2, 4242), cast(2, 4242), cast(2, 4242), cast(2, 4242)]});
  seen.push(null);
  seen.push({events: "x"});
  assert.deepStrictEqual(seen.list([])[0], {id: 4242, name: "", spec: "Chronomancer", count: 4});
  seen.push({agents, skills: {"4242": "Named"}, events: [cast(2, 4242)]});
  assert.strictEqual(seen.list([])[0].name, "Named");
});

test("seen_ties_sort_by_id", () => {
  const seen = R.createSeen();
  const agents = {1: {kind: "squad", account: ":A.1"}};
  seen.push({agents, skills: {}, events: [{type: "cast", src: 1, skill: 30}, {type: "cast", src: 1, skill: 20}]});
  assert.deepStrictEqual(seen.list([]).map(s => s.id), [20, 30]);
  assert.strictEqual(seen.list([])[0].spec, "", "no squad yet");
});
