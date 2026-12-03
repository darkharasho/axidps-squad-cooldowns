// Writes dev/preview.html (the board) with a stand-in SDK, a sample squad and casts, for checking
// the look outside the game. `node dev/preview.js`, then open dev/preview.html.
const fs = require("fs"), path = require("path");
const dir = path.join(__dirname, "..");

const THEME = `:root{--bg:#1b1f27;--raise:#2a303b;--line:#3a4150;--line-hi:#5a6476;--text:#d8dde6;--title:#fff;--dim:#8b93a3;` +
  `--accent:#e0a040;--bad:#e05a5a;--good:#6cc070;--rs:3px;--bw:1px;--rh:24px} body{background:var(--bg);color:var(--text);font:13px sans-serif;margin:0}`;

// The stand-in SDK: `feed()` runs once the page is ready.
const sdk = (feed, extra = "") => `<script>
const H = {}, LAST = {};
let SETTINGS = {};
window.axidps = {on(t, f) { (H[t] = H[t] || []).push(f); if (t in LAST) f(LAST[t]); },
  ready(f) { setTimeout(() => { f({plugin: "darkharasho.squad-cooldowns", window: "w", api: 1, permissions: []}); feed(); }, 0); },
  events: ["combat", "squad", "game"], esc: s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]),
  clock: ms => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); },
  specIcon: (s, k) => "../../axidps/node_modules/gw2-class-icons/wiki/" + (k === "svg" ? "svg/" : "40px/") + encodeURIComponent(s) + (k === "svg" ? ".svg" : ".png"), toast(t) { console.log("toast:", t); }, send(c, d) { console.log("send", c, JSON.stringify(d).slice(0, 80)); },
  settings: {get: () => JSON.parse(JSON.stringify(SETTINGS)), set(o) { SETTINGS = o; }},
  window: {setStatus(t) { document.title = t; }}};
const emit = (t, v) => { LAST[t] = v; (H[t] || []).forEach(f => f(v)); };
const m = (a, g, o) => Object.assign({name: a.slice(1, a.indexOf(".")), account: a, prof: 1, spec: "Firebrand", group: g, here: true, state: "up"}, o);
const SQUAD = {members: [m(":Rin.1", 1, {me: true}), m(":Jo.2", 1, {spec: "Chronomancer"}), m(":Kael.3", 1, {spec: "Mirage"}),
  m(":Mira.4", 1, {spec: "Spellbreaker", here: false}), m(":Tov.5", 1, {spec: "Reaper", state: "down"}),
  m(":Ash.6", 2, {spec: "Scourge"}), m(":Bex.7", 2, {spec: "Harbinger"}), m(":Cal.8", 2, {spec: "Virtuoso"}),
  m(":Dax.9", 2, {spec: "Druid"}),
  // A big squad: many mesmers on Veil, so the board shows its bar instead of dots.
  ...Array.from({length: 12}, (_, i) => m(":Mes" + i + "." + (20 + i), 3 + (i >> 2), {spec: "Chronomancer"}))], fight: {active: true}};
const AG = {}; SQUAD.members.forEach((x, i) => AG[i + 1] = {kind: "squad", account: x.account});
const cast = (t, src, skill) => ({t, type: "cast", src, dst: 0, skill});
${feed}
${extra}
</script>`;

const boardFeed = `function feed() {
  emit("game", {mode: "wvw", combat: true});
  emit("squad", SQUAD);
  emit("combat", {agents: AG, skills: {}, events: [
    cast(10000, 1, 9147), cast(10000, 2, 10187), cast(20000, 2, 10186), cast(190000, 3, 10187),
    cast(185000, 5, 29740), cast(190000, 5, 10546), cast(195000, 6, 10545), cast(10000, 6, 10620),
    cast(50000, 7, 42355), cast(198000, 7, 10607), cast(10000, 8, 10187), cast(10000, 9, 12638),
    ...Array.from({length: 12}, (_, i) => cast(120000 + i * 7000, 10 + i, 10187)),
    {t: 200000, type: "strike", src: 1, dst: 50, skill: 1, value: 1}].sort((a, b) => a.t - b.t)});
  emit("settings", {group: "Whole squad", "wvw-only": true});
}`;

function page(file, feed, extra) {
  let html = fs.readFileSync(path.join(dir, file), "utf8");
  html = html.replace('<script src="/_sdk/axidps.js"></script>', sdk(feed, extra));
  html = html.replace(/src="(\w+\.js)"/g, 'src="../$1"');
  return html.replace("<style>", `<style>${THEME}`);
}

const rowsFeed = `function feed() {
  emit("squad", SQUAD);
  const ev = [];
  for (let k = 0; k < 14; k++) ev.push(cast(1000 + k, 2, 10236));
  for (let k = 0; k < 6; k++) ev.push(cast(2000 + k, 1, 9153));
  for (let k = 0; k < 8; k++) ev.push(cast(3000 + k, 9, 31700));
  emit("combat", {agents: AG, skills: {"10236": "Signet of Inspiration", "9153": "\\"Stand Your Ground!\\"", "31700": "Glyph of Unity"}, events: ev});
  emit("settings", {});
}`;
// The GW2 API stand-in: every skill is a Thief skill with a 20 s recharge.
const fakeFetch = `window.fetch = async url => { const id = Number(/ids=(\\d+)/.exec(url)[1]);
  return {ok: true, json: async () => [{id, name: "API name " + id, professions: ["Thief"], facts: [{type: "Recharge", value: 20}]}]}; };`;

fs.writeFileSync(path.join(__dirname, "preview.html"), page("board.html", boardFeed));
fs.writeFileSync(path.join(__dirname, "rows-preview.html"), page("rows.html", rowsFeed, fakeFetch));
console.log("wrote dev/preview.html and dev/rows-preview.html");
module.exports = {page};
