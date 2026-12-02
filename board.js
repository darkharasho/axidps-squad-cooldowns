// Squad Cooldowns: which squad mates have the rows' skills ready, inferred from the casts axidps
// sees (pure, tested with node). Loaded in a page it sets `sqcdBoard`; under node it is the export.
(function (root) {
  "use strict";

  // A holder not seen casting any of a row's skills for this long is dropped from that row.
  const HOLD_MS = 600000;

  // Recharge modifiers the board can see in the combat feed (ids from api.guildwars2.com):
  // Mimic makes the mesmer's next utility skill within 10 s recharge in 1 s (not elites, heals,
  // shatters or Portal Entre); alacrity makes skills recharge 25% faster (at most 30 s of it).
  const MIMIC = 29578, MIMIC_MS = 10000, MIMIC_RECHARGE_MS = 1000;
  // Mesmer skills a board row may hold that Mimic doesn't touch: Portal Entre, and the elites and
  // weapon skills Mass Invisibility, Gravity Well and Temporal Curtain.
  const MIMIC_SKIPS = new Set([10197, 10245, 30359, 10186]);
  const ALACRITY = 30328, ALACRITY_RATE = 1.25, ALACRITY_MAX_MS = 30000;
  // A skill cast again sooner than its recharge allows (alacrity counted) teaches that player's
  // real recharge for it (traits): only when at least this much sooner, and never below half the
  // listed recharge (anything quicker is a reset, not a trait).
  const LEARN_SLACK_MS = 1000, LEARN_FLOOR = 0.5;

  // `local` arguments are the page's own clock (Date.now()); combat times are core's (`t`).
  function create() {
    let rows = [];
    let tracked = new Set();       // skill ids in any row
    let skillOf = new Map();       // skill id -> its row skill (the first row that has it)
    const casts = new Map();       // account -> Map(skill id -> {t, mimic}) of last casts
    const alac = new Map();        // account -> [[start, end]] of alacrity, oldest first
    const mimicUntil = new Map();  // account -> t their Mimic's Echo lasts until
    const learned = new Map();     // account -> Map(row skill's first id -> recharge ms seen)
    const accountOf = new Map();   // agent id -> account (squad members only)
    let members = new Map();       // account -> squad member
    let lastT = 0, localAt = 0;

    const coreNow = local => lastT + Math.max(0, local - localAt);

    function forget() { casts.clear(); alac.clear(); mimicUntil.clear(); learned.clear(); }

    // Recharge gained between a and b: real time plus a quarter of the time under alacrity.
    function gained(account, a, b) {
      let ms = Math.max(0, b - a);
      for (const [s, e] of alac.get(account) || []) ms += (ALACRITY_RATE - 1) * Math.max(0, Math.min(b, e) - Math.max(a, s));
      return ms;
    }
    // Time until `left` more recharge is gained from now, alacrity counted while it lasts.
    function wait(account, left, now) {
      if (left <= 0) return 0;
      const on = (alac.get(account) || []).find(([s, e]) => s <= now && now < e);
      if (!on) return left;
      const span = on[1] - now;
      return span * ALACRITY_RATE >= left ? left / ALACRITY_RATE : span + (left - span * ALACRITY_RATE);
    }
    const rechargeOf = (account, s) => {
      const l = learned.get(account), ms = l && l.get(s.ids[0]);
      return ms > 0 ? Math.min(ms, s.recharge_ms) : s.recharge_ms;
    };
    function alacrity(account, t, duration) {
      let list = alac.get(account);
      if (!list) { list = []; alac.set(account, list); }
      // Too old to matter to any timer: dropped.
      while (list.length && list[0][1] < t - HOLD_MS) list.shift();
      const last = list[list.length - 1];
      const d = typeof duration === "number" && duration > 0 ? duration : Infinity;
      // Duration stacks: more alacrity while it runs adds to what's left, up to 30 s.
      if (last && last[1] > t) last[1] = Math.min(t + ALACRITY_MAX_MS, last[1] + d);
      else list.push([t, Math.min(t + ALACRITY_MAX_MS, t + d)]);
    }
    function alacrityEnd(account, t) {
      const list = alac.get(account), last = list && list[list.length - 1];
      if (last && last[0] <= t && last[1] > t) last[1] = t;
    }

    function lastCast(byId, s) {
      let c = null;
      for (const id of s.ids) { const x = byId.get(id); if (x && (!c || x.t > c.t)) c = x; }
      return c;
    }

    function holderOf(row, account, byId, now) {
      let seen = -Infinity, soonest = Infinity;
      for (const s of row.skills) {
        if (!(s.recharge_ms > 0)) continue;
        const c = lastCast(byId, s);
        if (!c) continue;
        seen = Math.max(seen, c.t);
        const full = c.mimic ? MIMIC_RECHARGE_MS : rechargeOf(account, s);
        soonest = Math.min(soonest, Math.round(wait(account, full - gained(account, c.t, now), now)));
      }
      if (seen === -Infinity || now - seen > HOLD_MS) return null;
      const m = members.get(account);
      const status = members.size && !m ? "away" : m && m.here === false ? "away" : m && m.state !== "up" ? "down" :
        soonest === 0 ? "ready" : "cooling";
      return {account, name: m && m.name ? m.name : account.replace(/^:/, "").replace(/\.\d+$/, ""),
        spec: m && m.spec ? m.spec : "", me: !!(m && m.me), status, in_ms: soonest, group: m ? m.group : null};
    }

    function cast(acc, id, t) {
      let byId = casts.get(acc);
      if (!byId) { byId = new Map(); casts.set(acc, byId); }
      const s = skillOf.get(id), prev = s ? lastCast(byId, s) : null;
      if (prev && prev.t >= t) return;
      if (s && prev && !prev.mimic && s.recharge_ms > 0) {
        // Cast again sooner than its recharge allows: that's this player's recharge now.
        const got = gained(acc, prev.t, t);
        if (got + LEARN_SLACK_MS <= rechargeOf(acc, s) && got >= s.recharge_ms * LEARN_FLOOR) {
          let l = learned.get(acc);
          if (!l) { l = new Map(); learned.set(acc, l); }
          l.set(s.ids[0], Math.round(got));
        }
      }
      const echo = mimicUntil.get(acc);
      const mimic = echo >= t && !(s && s.ids.some(x => MIMIC_SKIPS.has(x))) && !MIMIC_SKIPS.has(id);
      if (mimic) mimicUntil.delete(acc);
      byId.set(id, {t, mimic});
    }

    return {
      // Rows as `sqcdRows.normalize` returns them.
      setRows(next) {
        rows = Array.isArray(next) ? next : [];
        tracked = new Set(rows.flatMap(r => r.skills.flatMap(s => s.ids)));
        skillOf = new Map();
        for (const r of rows) for (const s of r.skills) for (const id of s.ids) if (!skillOf.has(id)) skillOf.set(id, s);
      },
      // The feed lists only members you've been near on this map, so a missing member may have
      // left or may just be elsewhere: they show as away until they're listed again or their casts
      // are 10 minutes old. No squad at all (you left it) forgets every cast.
      squad(feed) {
        const list = feed && Array.isArray(feed.members) ? feed.members : [];
        members = new Map(list.filter(m => m && m.account).map(m => [m.account, m]));
        if (!members.size) forget();
      },
      push(batch, local) {
        if (!batch || typeof batch !== "object") return;
        // Agent ids are reused: an id that is now someone else is no longer that squad mate.
        for (const [id, a] of Object.entries(batch.agents || {})) {
          if (a && a.kind === "squad" && a.account) accountOf.set(Number(id), a.account);
          else accountOf.delete(Number(id));
        }
        for (const e of Array.isArray(batch.events) ? batch.events : []) {
          if (!e || typeof e.t !== "number") continue;
          // Core restarted (its clock went back): the old casts mean nothing now.
          if (e.t < lastT - 60000) { forget(); lastT = e.t; }
          if (e.t > lastT) lastT = e.t;
          if ((e.type === "buff" || e.type === "buff_end") && e.skill === ALACRITY) {
            const to = accountOf.get(e.dst);
            if (to && e.type === "buff") alacrity(to, e.t, e.duration);
            else if (to) alacrityEnd(to, e.t);
            continue;
          }
          if (e.type !== "cast") continue;
          const acc = accountOf.get(e.src);
          if (!acc) continue;
          if (e.skill === MIMIC) { mimicUntil.set(acc, e.t + MIMIC_MS); continue; }
          if (!tracked.has(e.skill)) continue;
          cast(acc, e.skill, e.t);
        }
        localAt = typeof local === "number" ? local : Date.now();
      },
      // opts.group: "all" or "mine" (the `me` member's group).
      view(local, opts) {
        const now = coreNow(local);
        const me = [...members.values()].find(m => m.me);
        const mine = opts && opts.group === "mine" && me;
        const out = [];
        for (const row of rows) {
          if (row.show === false) continue;
          const holders = [];
          for (const [acc, byId] of casts) {
            const h = holderOf(row, acc, byId, now);
            if (!h || (mine && h.group !== me.group)) continue;
            delete h.group;
            holders.push(h);
          }
          if (!holders.length) continue;
          holders.sort((a, b) => (a.status === "ready" ? 0 : 1) - (b.status === "ready" ? 0 : 1) ||
            a.in_ms - b.in_ms || a.name.localeCompare(b.name));
          const cooling = holders.filter(h => h.status === "cooling").map(h => h.in_ms);
          out.push({label: row.label || (row.skills[0] && row.skills[0].name) || "New row",
            ready: holders.filter(h => h.status === "ready").length,
            next_ms: cooling.length ? Math.min(...cooling) : null, holders});
        }
        return {rows: out};
      },
    };
  }

  const api = {create, HOLD_MS, MIMIC, ALACRITY};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.sqcdBoard = api;
})(typeof window !== "undefined" ? window : globalThis);
