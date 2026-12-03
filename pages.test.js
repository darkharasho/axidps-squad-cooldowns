// Runs the pages' own scripts against a stand-in SDK that delivers events in the host's order:
// `ready` first (settings still {}), then `settings`, then feeds.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path"), vm = require("vm");
const R = require("./rows.js");

function load(file, stored, extra = {}) {
  const html = fs.readFileSync(path.join(__dirname, file), "utf8");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const H = {}, sent = [], saved = [];
  let settings = {}, readyFn = null;
  const els = {};
  const el = id => els[id] || (els[id] = {id, innerHTML: "", textContent: "", value: "", hidden: false, listeners: {},
    addEventListener(t, f) { this.listeners[t] = f; }, focus() { this.focused = true; }});
  const out = el("out");
  const axidps = {
    on(t, f) { (H[t] = H[t] || []).push(f); },
    ready(f) { readyFn = f; },
    events: ["combat", "squad", "game"],
    esc: s => String(s), clock: ms => String(ms), specIcon: () => "", toast() {},
    send(c, d) { sent.push(JSON.parse(JSON.stringify(d))); },
    settings: {get: () => JSON.parse(JSON.stringify(settings)), set(o) { settings = o; saved.push(JSON.parse(JSON.stringify(o))); }},
    window: {setStatus() {}},
  };
  const ctx = {axidps, document: {getElementById: el}, console, setInterval() {}, setTimeout, clearTimeout,
    Date, JSON, Math, Number, String, Set, Map, Promise, fetch: () => new Promise(() => {}),
    sqcdRows: R, sqcdBoard: require("./board.js"), sqcdSkills: require("./skills.js"), sqcdCatalogue: require("./catalogue.js"),
    sqcdAllSkills: require("./allskills.js"), sqcdPicker: require("./picker.js")};
  Object.assign(ctx, extra);
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const s of scripts) vm.runInContext(s, ctx);
  const emit = (t, v) => (H[t] || []).forEach(f => f(v));
  return {
    sent, saved, out, emit, el,
    start() {
      readyFn({plugin: "darkharasho.squad-cooldowns", window: "w", api: 1, permissions: []});
      settings = JSON.parse(JSON.stringify(stored));
      emit("settings", axidps.settings.get());
    },
  };
}

const CUSTOM = R.normalize([{label: "Custom 1", show: true, skills: [{ids: [4242], name: "Mine", prof: "Thief", recharge_ms: 9000}]}]);

test("editor_keeps_stored_rows_on_start", () => {
  const p = load("rows.html", {rows: CUSTOM});
  p.start();
  assert.ok(p.sent.length >= 1, "it sends its rows once loaded");
  for (const m of p.sent) assert.deepStrictEqual(m.rows, CUSTOM, "never sends anything but the stored rows");
  for (const s of p.saved) assert.deepStrictEqual(s.rows, CUSTOM, "never saves defaults over them");
  assert.ok(p.out.innerHTML.includes("Mine"));
  // The board asks: the answer is the stored rows.
  p.sent.length = 0;
  p.emit("channel", {channel: R.CHANNEL, from: "darkharasho.squad-cooldowns", data: {want: "rows"}});
  assert.deepStrictEqual(p.sent, [{rows: CUSTOM}]);
});

test("editor_with_nothing_stored_uses_defaults", () => {
  const p = load("rows.html", {});
  p.start();
  assert.deepStrictEqual(p.sent.at(-1).rows, R.defaults());
});

test("board_uses_stored_rows_on_start", () => {
  const p = load("board.html", {rows: CUSTOM, "wvw-only": false, group: "Whole squad"});
  p.start();
  p.emit("squad", {members: [{account: ":A.1", name: "A", spec: "Daredevil", group: 1, here: true, state: "up", me: true}]});
  p.emit("combat", {agents: {1: {kind: "squad", account: ":A.1"}}, skills: {}, events: [{t: 1000, type: "cast", src: 1, dst: 0, skill: 4242}]});
  p.emit("settings", {rows: CUSTOM, "wvw-only": false, group: "Whole squad"});
  assert.ok(p.out.innerHTML.includes("Custom 1"), p.out.innerHTML);
  assert.deepStrictEqual(p.saved, [], "the board saves only rows it gets from the editor");
});

const click = (p, sel) => {
  // The pages act on mousedown: a redraw between press and release can't lose the click.
  const f = (p.el("page").listeners.mousedown) || p.out.listeners.mousedown;
  assert.ok(f, "acts on mousedown");
  f({button: 0, target: {closest: () => sel}});
};
const btn = (a, d = {}) => ({disabled: false, dataset: Object.assign({a}, d)});
const AG = {1: {kind: "squad", account: ":A.1"}};
const casts = (n, skill) => ({agents: AG, skills: {[skill]: "Thing"}, events: Array.from({length: n}, (_, k) => ({t: k, type: "cast", src: 1, dst: 0, skill}))});

test("editor_seen_list_holds_still_while_counts_change", () => {
  const p = load("rows.html", {});
  p.start();
  click(p, btn("add", {i: "0"}));
  const pb = p.el("pbody");
  p.emit("combat", casts(3, 777));
  const html = pb.innerHTML;
  assert.ok(html.includes("Thing"));
  p.emit("combat", casts(2, 777));
  assert.strictEqual(pb.innerHTML, html, "a new count alone doesn't redraw the buttons");
  p.emit("combat", casts(1, 778));
  assert.notStrictEqual(pb.innerHTML, html, "a new skill does");
});

test("editor_seen_add_survives_a_hung_api", async () => {
  // fetch never answers until aborted; timers fire at once.
  const fetch = (url, o) => new Promise((_, rej) => o && o.signal && o.signal.addEventListener("abort", () => rej(new Error("aborted"))));
  const p = load("rows.html", {}, {fetch, AbortController, setTimeout: f => { Promise.resolve().then(f); return 1; }});
  p.start();
  click(p, btn("add", {i: "0"}));
  p.emit("combat", casts(3, 777));
  click(p, btn("seen", {v: "777"}));
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  const veil = p.sent.at(-1).rows[0];
  assert.deepStrictEqual(veil.skills.at(-1), {ids: [777], name: "Thing", prof: "", recharge_ms: 0});
  // And the next add still works.
  p.emit("combat", casts(2, 778));
  click(p, btn("seen", {v: "778"}));
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  assert.deepStrictEqual(p.sent.at(-1).rows[0].skills.at(-1).ids, [778]);
});

test("board_rows_fold_on_mousedown", () => {
  const p = load("board.html", {rows: CUSTOM, "wvw-only": false});
  p.start();
  p.emit("squad", {members: [{account: ":A.1", name: "A", spec: "Daredevil", group: 1, here: true, state: "up", me: true}]});
  p.emit("combat", {agents: AG, skills: {}, events: [{t: 1000, type: "cast", src: 1, dst: 0, skill: 4242}]});
  p.emit("settings", {rows: CUSTOM, "wvw-only": false});
  const f = p.out.listeners.mousedown;
  assert.ok(f, "acts on mousedown");
  f({button: 0, target: {closest: () => ({dataset: {label: "Custom 1"}})}});
  assert.ok(p.out.innerHTML.includes('class="hs"'));
});

test("editor_rename_from_presets", () => {
  const p = load("rows.html", {});
  p.start();
  assert.ok(!/data-a="label"[^>]*data-tip/.test(p.out.innerHTML), "no tooltip to sit over the name list");
  click(p, btn("label", {i: "0"}));
  assert.strictEqual(p.el("ren").hidden, false, "the rename bar opens");
  assert.ok(p.el("rpre").innerHTML.includes('data-a="setlabel"'), "with the suggested names");
  click(p, btn("setlabel", {i: "0", v: "Stability"}));
  assert.strictEqual(p.sent.at(-1).rows[0].label, "Stability");
  assert.strictEqual(p.saved.at(-1).rows[0].label, "Stability");
  assert.ok(p.el("ren").hidden, "the bar closes");
});

test("editor_rename_by_typing", () => {
  const p = load("rows.html", {});
  p.start();
  click(p, btn("label", {i: "1"}));
  const nm = p.el("nm");
  assert.ok(nm.focused, "the name box takes focus");
  assert.strictEqual(nm.value, "Portal", "it starts with the row's name");
  assert.strictEqual(p.el("rto").textContent, "Portal");
  nm.value = "  Tag   portal ";
  let prevented = false;
  nm.listeners.keydown({key: "Enter", preventDefault() { prevented = true; }});
  assert.ok(prevented);
  assert.strictEqual(p.sent.at(-1).rows[1].label, "Tag portal");
  assert.strictEqual(p.saved.at(-1).rows[1].label, "Tag portal");
  assert.ok(p.el("ren").hidden);
  assert.match(p.out.innerHTML, /Tag portal/);
  // A name another row has: refused, said so, the bar stays.
  click(p, btn("label", {i: "1"}));
  nm.value = "veil";
  const n = p.sent.length;
  click(p, btn("rename"));
  assert.strictEqual(p.sent.length, n, "nothing sent");
  assert.strictEqual(p.el("ren").hidden, false);
  assert.match(p.el("rmsg").textContent, /Another row is called/);
  // Blank: the first skill's name; Escape closes without renaming.
  nm.value = "";
  click(p, btn("rename"));
  assert.strictEqual(p.sent.at(-1).rows[1].label, null);
  click(p, btn("label", {i: "0"}));
  nm.value = "Gone";
  nm.listeners.keydown({key: "Escape", preventDefault() {}});
  assert.ok(p.el("ren").hidden);
  assert.strictEqual(p.sent.at(-1).rows[0].label, "Veil");
});

test("editor_picker_searches_and_adds_with_icons", () => {
  const p = load("rows.html", {rows: CUSTOM});
  p.start();
  assert.ok(p.el("pick").hidden, "closed until + Add skill");
  click(p, btn("add", {i: "0"}));
  assert.strictEqual(p.el("pick").hidden, false);
  assert.ok(p.el("q").focused, "the search box takes focus");
  assert.strictEqual(p.el("pto").textContent, "Custom 1");
  const q = p.el("q");
  q.value = "veil";
  q.listeners.input({target: q});
  const pb = p.el("pbody").innerHTML;
  assert.match(pb, /Veil/);
  assert.match(pb, /render\.guildwars2\.com/, "icons");
  // Enter adds the first match not in a row yet.
  let prevented = false;
  q.listeners.keydown({key: "Enter", preventDefault() { prevented = true; }});
  assert.ok(prevented);
  const added = p.sent.at(-1).rows[0].skills.at(-1);
  assert.strictEqual(added.name, "Veil");
  assert.strictEqual(added.recharge_ms, 72000, "the curated WvW recharge");
  assert.match(p.el("pbody").innerHTML, /Added/);
  // The rows list shows the icon too.
  assert.match(p.out.innerHTML, /class="ic" src="https:\/\/render/);
});

test("editor_picker_browse_tabs_and_entry_add", () => {
  const p = load("rows.html", {rows: CUSTOM});
  p.start();
  click(p, btn("add", {i: "0"}));
  click(p, btn("tab", {v: "all"}));
  click(p, btn("prof", {v: "Necromancer"}));
  const pb = p.el("pbody").innerHTML;
  assert.match(pb, /Well of Corruption/);
  click(p, btn("entry", {v: "42355"}));
  assert.strictEqual(p.sent.at(-1).rows[0].skills.at(-1).name, "Ghastly Breach");
  click(p, btn("close"));
  assert.ok(p.el("pick").hidden);
});
