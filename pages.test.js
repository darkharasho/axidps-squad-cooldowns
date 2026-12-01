// Runs the pages' own scripts against a stand-in SDK that delivers events in the host's order:
// `ready` first (settings still {}), then `settings`, then feeds.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path"), vm = require("vm");
const R = require("./rows.js");

function load(file, stored) {
  const html = fs.readFileSync(path.join(__dirname, file), "utf8");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const H = {}, sent = [], saved = [];
  let settings = {}, readyFn = null;
  const out = {innerHTML: "", listeners: {}, addEventListener(t, f) { this.listeners[t] = f; }};
  const axidps = {
    on(t, f) { (H[t] = H[t] || []).push(f); },
    ready(f) { readyFn = f; },
    events: ["combat", "squad", "game"],
    esc: s => String(s), clock: ms => String(ms), specIcon: () => "", toast() {},
    send(c, d) { sent.push(JSON.parse(JSON.stringify(d))); },
    settings: {get: () => JSON.parse(JSON.stringify(settings)), set(o) { settings = o; saved.push(JSON.parse(JSON.stringify(o))); }},
    window: {setStatus() {}},
  };
  const ctx = {axidps, document: {getElementById: () => out}, console, setInterval() {}, setTimeout, clearTimeout,
    Date, JSON, Math, Number, String, Set, Map, Promise, fetch: () => new Promise(() => {}),
    sqcdRows: R, sqcdBoard: require("./board.js"), sqcdSkills: require("./skills.js"), sqcdCatalogue: require("./catalogue.js")};
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const s of scripts) vm.runInContext(s, ctx);
  const emit = (t, v) => (H[t] || []).forEach(f => f(v));
  return {
    sent, saved, out, emit,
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
