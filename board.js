// Squad Cooldowns: which squad mates have the rows' skills ready, inferred from the casts axidps
// sees (pure, tested with node). Loaded in a page it sets `sqcdBoard`; under node it is the export.
(function (root) {
  "use strict";

  // A holder not seen casting any of a row's skills for this long is dropped from that row.
  const HOLD_MS = 600000;

  // `local` arguments are the page's own clock (Date.now()); combat times are core's (`t`).
  function create() {
    let rows = [];
    let tracked = new Set();       // skill ids in any row
    const casts = new Map();       // account -> Map(skill id -> last cast t)
    const accountOf = new Map();   // agent id -> account (squad members only)
    let members = new Map();       // account -> squad member
    let lastT = 0, localAt = 0;

    const coreNow = local => lastT + Math.max(0, local - localAt);

    function holderOf(row, account, byId, now) {
      let seen = -Infinity, soonest = Infinity;
      for (const s of row.skills) {
        if (!(s.recharge_ms > 0)) continue;
        let t = -Infinity;
        for (const id of s.ids) if (byId.has(id)) t = Math.max(t, byId.get(id));
        if (t === -Infinity) continue;
        seen = Math.max(seen, t);
        soonest = Math.min(soonest, Math.max(0, t + s.recharge_ms - now));
      }
      if (seen === -Infinity || now - seen > HOLD_MS) return null;
      const m = members.get(account);
      const status = members.size && !m ? "away" : m && m.here === false ? "away" : m && m.state !== "up" ? "down" :
        soonest === 0 ? "ready" : "cooling";
      return {account, name: m && m.name ? m.name : account.replace(/^:/, "").replace(/\.\d+$/, ""),
        spec: m && m.spec ? m.spec : "", me: !!(m && m.me), status, in_ms: soonest, group: m ? m.group : null};
    }

    return {
      // Rows as `sqcdRows.normalize` returns them.
      setRows(next) {
        rows = Array.isArray(next) ? next : [];
        tracked = new Set(rows.flatMap(r => r.skills.flatMap(s => s.ids)));
      },
      // The feed lists only members you've been near on this map, so a missing member may have
      // left or may just be elsewhere: they show as away until they're listed again or their casts
      // are 10 minutes old. No squad at all (you left it) forgets every cast.
      squad(feed) {
        const list = feed && Array.isArray(feed.members) ? feed.members : [];
        members = new Map(list.filter(m => m && m.account).map(m => [m.account, m]));
        if (!members.size) casts.clear();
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
          if (e.t < lastT - 60000) { casts.clear(); lastT = e.t; }
          if (e.t > lastT) lastT = e.t;
          if (e.type !== "cast" || !tracked.has(e.skill)) continue;
          const acc = accountOf.get(e.src);
          if (!acc) continue;
          let byId = casts.get(acc);
          if (!byId) { byId = new Map(); casts.set(acc, byId); }
          if (!(byId.get(e.skill) >= e.t)) byId.set(e.skill, e.t);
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

  const api = {create, HOLD_MS};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.sqcdBoard = api;
})(typeof window !== "undefined" ? window : globalThis);
