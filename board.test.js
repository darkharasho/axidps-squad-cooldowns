const test = require("node:test");
const assert = require("node:assert");
const B = require("./board.js");

const member = (account, group, o = {}) => Object.assign({name: account.slice(1, account.indexOf(".")), account,
  prof: 7, elite: 40, spec: "Chronomancer", group, me: false, commander: false, here: true, state: "up"}, o);
const SQUAD = {members: [member(":Me.1", 1, {me: true}), member(":Ann.2", 1), member(":Bo.3", 1),
  member(":Cy.4", 2), member(":Di.5", 2)], commander: null, fight: {active: true}};
const AG = {1: {kind: "squad", account: ":Me.1", me: true}, 2: {kind: "squad", account: ":Ann.2"},
  3: {kind: "squad", account: ":Bo.3"}, 4: {kind: "squad", account: ":Cy.4"}, 5: {kind: "squad", account: ":Di.5"},
  20: {kind: "player", team: 5, prof: 7, spec: "Mirage"}};
const cast = (t, src, skill) => ({t, type: "cast", src, dst: 0, skill});
const tick = t => ({t, type: "strike", src: 20, dst: 21, skill: 1, value: 1});
const batch = (events, agents = AG) => ({events, agents, skills: {}, missed: 0});
const sk = (id, recharge_ms, name = "s" + id) => ({ids: [id], name, prof: "Mesmer", recharge_ms});
const VEIL = {label: "Veil", show: true, skills: [sk(10187, 30000, "Veil")]};
const PORTAL = {label: "Portal", show: true, skills: [sk(10197, 72000, "Portal Entre")]};
const ALL = {group: "all"};

function board(rows = [VEIL, PORTAL], squad = SQUAD) {
  const b = B.create();
  b.setRows(rows);
  b.squad(squad, 0);
  return b;
}
const row = (v, label) => v.rows.find(r => r.label === label);

test("cast_then_ready", () => {
  const b = board();
  b.push(batch([cast(1000, 3, 10187)]), 0);
  let r = row(b.view(0, ALL), "Veil");
  assert.deepStrictEqual([r.ready, r.next_ms], [0, 30000]);
  assert.strictEqual(r.holders.length, 1);
  assert.deepStrictEqual([r.holders[0].account, r.holders[0].name, r.holders[0].spec, r.holders[0].me], [":Bo.3", "Bo", "Chronomancer", false]);
  assert.deepStrictEqual([r.holders[0].status, r.holders[0].in_ms], ["cooling", 30000]);
  b.push(batch([tick(31000)]), 0);
  r = row(b.view(0, ALL), "Veil");
  assert.deepStrictEqual([r.ready, r.next_ms, r.holders[0].status, r.holders[0].in_ms], [1, null, "ready", 0]);
  assert.strictEqual(row(b.view(0, ALL), "Portal"), undefined, "rows with no holders are left out");
});

test("clock_advances_between_batches", () => {
  const b = board();
  b.push(batch([cast(1000, 3, 10187)]), 5000);
  assert.strictEqual(row(b.view(5000, ALL), "Veil").holders[0].in_ms, 30000);
  assert.strictEqual(row(b.view(20000, ALL), "Veil").holders[0].in_ms, 15000);
  assert.strictEqual(row(b.view(40000, ALL), "Veil").holders[0].status, "ready");
  assert.strictEqual(row(b.view(1000, ALL), "Veil").holders[0].in_ms, 30000, "a local time before the batch doesn't go back");
});

test("agent_id_reuse", () => {
  const b = board();
  b.push(batch([cast(1000, 2, 10187)], {2: {kind: "squad", account: ":Ann.2"}}), 0);
  b.push(batch([cast(2000, 2, 10197)], {2: {kind: "squad", account: ":Bo.3"}}), 0);
  const v = b.view(0, ALL);
  assert.deepStrictEqual(row(v, "Veil").holders.map(h => h.account), [":Ann.2"]);
  assert.deepStrictEqual(row(v, "Portal").holders.map(h => h.account), [":Bo.3"]);
  // An id that now names a non-squad agent is nobody's.
  b.push(batch([cast(3000, 2, 10187)], {2: {kind: "player"}}), 0);
  assert.deepStrictEqual(row(b.view(0, ALL), "Veil").holders.map(h => h.account), [":Ann.2"]);
});

test("away_and_down_not_counted", () => {
  const sq = {members: [member(":Me.1", 1, {me: true}), member(":Ann.2", 1, {here: false}), member(":Bo.3", 1, {state: "down"}),
    member(":Cy.4", 2, {state: "dead"})]};
  const b = board([VEIL], sq);
  b.push(batch([cast(0, 2, 10187), cast(0, 3, 10187), cast(0, 4, 10187)]), 0);
  b.push(batch([tick(40000)]), 0);
  const r = row(b.view(0, ALL), "Veil");
  assert.strictEqual(r.ready, 0);
  assert.deepStrictEqual(Object.fromEntries(r.holders.map(h => [h.account, h.status])),
    {":Ann.2": "away", ":Bo.3": "down", ":Cy.4": "down"});
  // Away beats down.
  b.squad({members: [member(":Ann.2", 1, {here: false, state: "dead"})]}, 0);
  assert.strictEqual(row(b.view(0, ALL), "Veil").holders[0].status, "away");
});

test("expiry_after_10_minutes", () => {
  const b = board();
  b.push(batch([cast(1000, 3, 10187), tick(601000)]), 0);
  assert.strictEqual(row(b.view(0, ALL), "Veil").holders.length, 1);
  assert.strictEqual(row(b.view(1, ALL), "Veil"), undefined);
});

test("leaving_squad_greys_holder", () => {
  // The squad feed lists only members you've been near on this map, so a missing member may have
  // left or may just be elsewhere: either way they aren't counted, and they drop after 10 minutes.
  const b = board();
  b.push(batch([cast(1000, 2, 10187), cast(1000, 2, 10197), cast(1000, 3, 10187), tick(40000)]), 0);
  b.squad({members: SQUAD.members.filter(m => m.account !== ":Ann.2")}, 0);
  const v = b.view(0, ALL);
  assert.deepStrictEqual(row(v, "Veil").holders.map(h => [h.account, h.status]), [[":Bo.3", "ready"], [":Ann.2", "away"]]);
  assert.strictEqual(row(v, "Veil").ready, 1);
  assert.strictEqual(row(b.view(0, {group: "mine"}), "Veil").holders.length, 1, "a missing member is in no group");
  b.squad(SQUAD, 0);
  assert.strictEqual(row(b.view(0, ALL), "Veil").ready, 2);
});

test("map_change_keeps_holders", () => {
  const b = board();
  b.push(batch([cast(1000, 2, 10187), cast(1000, 3, 10187), tick(40000)]), 0);
  // New map: only you are listed until you come near the others.
  b.squad({members: [SQUAD.members[0]]}, 0);
  b.squad(SQUAD, 0);
  assert.strictEqual(row(b.view(0, ALL), "Veil").ready, 2);
});

test("no_squad_clears_holders", () => {
  const b = board();
  b.push(batch([cast(1000, 2, 10187)]), 0);
  b.squad(null, 0);
  b.squad(SQUAD, 0);
  assert.deepStrictEqual(b.view(0, ALL).rows, []);
});

test("non_squad_and_unknown_ignored", () => {
  const b = board();
  b.push(batch([cast(1000, 20, 10187), cast(1000, 77, 10187), cast(1000, 2, 99999)]), 0);
  assert.deepStrictEqual(b.view(0, ALL).rows, []);
  b.push(null, 0);
  b.push({events: "x"}, 0);
  b.push(batch([null, {type: "cast"}]), 0);
  assert.deepStrictEqual(b.view(0, ALL).rows, []);
});

test("recharge_edit_applies_live", () => {
  const b = board();
  b.push(batch([cast(0, 3, 10187), tick(10000)]), 0);
  assert.strictEqual(row(b.view(0, ALL), "Veil").holders[0].status, "cooling");
  b.setRows([{label: "Veil", show: true, skills: [sk(10187, 10000)]}]);
  assert.strictEqual(row(b.view(0, ALL), "Veil").holders[0].status, "ready");
});

test("zero_recharge_ignored", () => {
  const b = board([{label: "Custom 1", show: true, skills: [sk(4242, 0)]}]);
  b.push(batch([cast(0, 3, 4242)]), 0);
  assert.deepStrictEqual(b.view(0, ALL).rows, []);
  // Once the player sets a time, the cast already seen counts.
  b.setRows([{label: "Custom 1", show: true, skills: [sk(4242, 20000)]}]);
  assert.strictEqual(row(b.view(0, ALL), "Custom 1").holders[0].in_ms, 20000);
});

test("multi_skill_row_one_dot", () => {
  const wells = {label: "Wells", show: true, skills: [sk(10545, 32000), sk(10546, 25000)]};
  const b = board([wells]);
  b.push(batch([cast(0, 2, 10545), cast(0, 2, 10546)]), 0);
  const r = row(b.view(0, ALL), "Wells");
  assert.strictEqual(r.holders.length, 1);
  assert.strictEqual(r.holders[0].in_ms, 25000);
  assert.strictEqual(r.next_ms, 25000);
});

test("skill_with_two_ids", () => {
  const b = board([{label: "Veil", show: true, skills: [{ids: [10187, 50414], name: "Veil", prof: "Mesmer", recharge_ms: 30000}]}]);
  b.push(batch([cast(0, 2, 10187), cast(5000, 2, 50414)]), 0);
  assert.strictEqual(row(b.view(0, ALL), "Veil").holders[0].in_ms, 30000, "the later cast of either id counts");
});

test("same_id_in_two_rows", () => {
  const b = board([VEIL, {label: "Custom 1", show: true, skills: [sk(10187, 30000)]}]);
  b.push(batch([cast(0, 2, 10187)]), 0);
  const v = b.view(0, ALL);
  assert.deepStrictEqual(v.rows.map(r => r.label), ["Veil", "Custom 1"]);
});

test("label_null_uses_first_skill_name", () => {
  const b = board([{label: null, show: true, skills: [sk(10187, 30000, "Veil")]}]);
  b.push(batch([cast(0, 2, 10187)]), 0);
  assert.strictEqual(b.view(0, ALL).rows[0].label, "Veil");
});

test("hidden_rows_and_my_group", () => {
  const b = board([VEIL, {...PORTAL, show: false}]);
  b.push(batch([cast(0, 2, 10187), cast(0, 4, 10187), cast(0, 2, 10197)]), 0);
  assert.deepStrictEqual(b.view(0, ALL).rows.map(r => r.label), ["Veil"]);
  assert.deepStrictEqual(row(b.view(0, {group: "mine"}), "Veil").holders.map(h => h.account), [":Ann.2"]);
  assert.strictEqual(row(b.view(0, ALL), "Veil").holders.length, 2);
});

test("holder_order_and_me", () => {
  const b = board([VEIL]);
  b.push(batch([cast(0, 1, 10187), cast(5000, 3, 10187), cast(2000, 2, 10187), tick(31000)]), 0);
  const hs = row(b.view(0, ALL), "Veil").holders;
  assert.deepStrictEqual(hs.map(h => [h.name, h.status, h.in_ms, h.me]),
    [["Me", "ready", 0, true], ["Ann", "cooling", 1000, false], ["Bo", "cooling", 4000, false]]);
  assert.strictEqual(row(b.view(0, ALL), "Veil").ready, 1);
  assert.strictEqual(row(b.view(0, ALL), "Veil").next_ms, 1000);
});

test("core_restart_clears", () => {
  const b = board();
  b.push(batch([cast(500000, 2, 10187)]), 0);
  b.push(batch([cast(1000, 3, 10197)]), 0);
  const v = b.view(0, ALL);
  assert.strictEqual(row(v, "Veil"), undefined);
  assert.strictEqual(row(v, "Portal").holders[0].in_ms, 72000);
});
