// Copyright (c) 2026 Mohammadamin Zare, University College London. All rights reserved. See LICENSE.
// The ISA page. Holdings live in localStorage, and also in the person's account when they are signed in. Each world event carries Claude's escalation scenario
// (how far each market factor would move); this file turns it into pounds using each holding's measured
// sensitivities: move% = Σ beta[factor] × scenario[factor] + any sector-specific effect.
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const KEY = "gst-isa-holdings";
  const gbp = (v, sign) => (sign && v > 0 ? "+" : v < 0 ? "−" : "") + "£" + Math.abs(v).toLocaleString("en-GB", { maximumFractionDigits: Math.abs(v) < 10 ? 2 : 0 });
  const pc = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "%";
  let U = null, EV = null, holdings = [];

  const load = () => { try { holdings = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { holdings = null; } };
  let signedIn = false, pushTimer = 0;
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(holdings)); } catch { /* private mode: keep in memory */ }
    if (signedIn) { clearTimeout(pushTimer); pushTimer = setTimeout(push, 800); } // typing a value saves once, after a pause
  };
  async function push() {
    try {
      const r = await fetch("/api/me/holdings", { method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ holdings }) });
      if (r.status === 401) { signedIn = false; note("out"); return; }
      note(r.ok ? "saved" : "error");
    } catch { note("error"); }
  }
  function note(state) {
    const el = $("#save-note"); if (!el) return;
    const base = "Add what you hold and roughly how much it is worth today. ";
    el.innerHTML = base + ({
      saved: "Saved to your account, so it's on every device you sign in on.",
      error: "Couldn't save to your account just now; it's still saved in this browser and will save again on your next change.",
      out: 'Saved in this browser only. <a href="/account?next=isa">Sign in</a> to keep it on every device.',
      local: 'Saved in this browser only: nothing you type here is sent to us. <a href="/account?next=isa&new=1">Create a free account</a> to keep it on every device.',
    })[state];
  }
  // Signed in: the account's saved ISA wins; if the account has none yet, what's in this browser is saved to it
  async function syncAccount() {
    try {
      const c = await (await fetch("/api/auth/config", { credentials: "same-origin" })).json();
      if (!c.enabled) return;
      if (!c.signedIn) return note("local");
      const me = await (await fetch("/api/me", { credentials: "same-origin" })).json();
      signedIn = true;
      if (Array.isArray(me.holdings)) {
        holdings = me.holdings.filter(([s]) => bySym(s));
        try { localStorage.setItem(KEY, JSON.stringify(holdings)); } catch { /* private mode */ }
        renderRows(); renderStress(); renderEvents(); note("saved");
      } else push();
    } catch { /* offline or accounts down: the browser copy still works */ }
  }
  const bySym = (s) => U.holdings.find((h) => h.sym === s);

  // ---- maths: what a scenario does to one holding and to the whole ISA
  function movePct(h, scen, sectorFx = []) {
    let m = 0;
    for (const f of U.factors) m += (h.beta[f.id] || 0) * (scen[f.id] || 0);
    for (const s of sectorFx) if (s.sector === h.sector) m += s.pct;
    return m;
  }
  function priceIt(scen, sectorFx) {
    const lines = holdings.map(([sym, val]) => { const h = bySym(sym); if (!h) return null; const p = movePct(h, scen, sectorFx); return { h, val, pct: p, gbp: (val * p) / 100 }; }).filter(Boolean);
    const total = lines.reduce((s, l) => s + l.val, 0), gbpSum = lines.reduce((s, l) => s + l.gbp, 0);
    return { lines: lines.sort((a, b) => Math.abs(b.gbp) - Math.abs(a.gbp)), gbp: gbpSum, pct: total ? (gbpSum / total) * 100 : 0, total };
  }

  // ---- portfolio editor
  function renderRows() {
    const total = holdings.reduce((s, [, v]) => s + v, 0);
    $("#total").textContent = gbp(total);
    $("#rows").innerHTML = holdings.length ? holdings.map(([sym, val], i) => {
      const h = bySym(sym); if (!h) return "";
      return `<div class="row"><div class="nm">${esc(h.name)}<small>${esc(U.sectors[h.sector])} · ${esc(sym.replace(".L", ""))}</small></div>
        <div class="money"><span>£</span><input data-i="${i}" type="number" inputmode="decimal" min="0" step="50" value="${val}" aria-label="Value of ${esc(h.name)} in pounds" /></div>
        <button class="x" data-del="${i}" aria-label="Remove ${esc(h.name)}">×</button></div>`;
    }).join("") : `<div class="empty">Your ISA is empty. Add a holding below, or <button class="link" data-sample>try the example ISA</button>.</div>`;
  }
  function refresh() { save(); renderRows(); renderStress(); renderEvents(); }

  $("#rows").addEventListener("input", (e) => {
    const i = e.target.dataset.i; if (i == null) return;
    holdings[i][1] = Math.max(0, Number(e.target.value) || 0);
    save(); $("#total").textContent = gbp(holdings.reduce((s, [, v]) => s + v, 0)); renderStress(); renderEvents();
  });
  document.addEventListener("click", (e) => {
    const del = e.target.closest("[data-del]");
    if (del) { holdings.splice(Number(del.dataset.del), 1); refresh(); }
    if (e.target.closest("[data-sample]")) { holdings = U.sample.map((x) => [...x]); refresh(); }
  });
  $("#sample-btn").addEventListener("click", () => { holdings = U.sample.map((x) => [...x]); refresh(); });
  $("#clear-btn").addEventListener("click", () => { holdings = []; refresh(); });
  $("#add-btn").addEventListener("click", () => {
    const sym = $("#add-sel").value, val = Number($("#add-val").value) || 0;
    if (!sym) return;
    const at = holdings.findIndex(([s]) => s === sym);
    if (at >= 0) holdings[at][1] += val; else holdings.push([sym, val || 1000]);
    $("#add-val").value = ""; refresh();
  });

  // ---- exposure at a glance: one factor at a time
  const STRESS = [
    { f: "oil", v: 10, q: "Oil price rises 10%" },
    { f: "world", v: -10, q: "World stock markets fall 10%" },
    { f: "gbp", v: 5, q: "The pound strengthens 5% against the dollar" },
    { f: "gilts", v: -5, q: "UK interest rates jump (gilts fall 5%)" },
    { f: "gold", v: 10, q: "Gold rises 10%" },
  ];
  function renderStress() {
    if (!holdings.length) { $("#stress").innerHTML = `<div class="empty">Add holdings to see this.</div>`; return; }
    $("#stress").innerHTML = STRESS.map((s) => {
      const r = priceIt({ [s.f]: s.v });
      const top = r.lines.filter((l) => Math.abs(l.gbp) >= 1).slice(0, 2).map((l) => `${esc(l.h.name)} ${gbp(l.gbp, true)}`).join(", ");
      return `<div class="srow"><span class="q">${s.q}</span><span class="v ${r.gbp >= 0 ? "up" : "down"}">${gbp(r.gbp, true)}</span>
        <span class="why">${pc(r.pct)} of your ISA${top ? ` · mostly ${top}` : ""}</span></div>`;
    }).join("");
  }

  // ---- world events
  const STATUS = { escalating: "Escalating", developing: "Developing", easing: "Easing", steady: "Steady" };
  const CAT = { conflict: "Conflict", shipping: "Shipping", trade: "Trade", sanctions: "Sanctions", central_bank: "Interest rates", politics: "Politics", energy: "Energy", other: "World" };
  const FL = { world: "World shares", oil: "Oil", gold: "Gold", gbp: "£ vs $", gilts: "Gilts" };
  function renderEvents() {
    const list = $("#events-list");
    if (!EV) { list.innerHTML = `<div class="ev-empty"><span class="skeleton"></span></div>`; return; }
    if (!EV.events?.length) {
      list.innerHTML = `<div class="ev-empty">${!EV.enabled ? "World-event scanning is switched off on this server (no AI key)."
        : EV.error ? "The world-event scan is temporarily unavailable. It retries every hour." : "The first scan of world events is running. Check back in a few minutes."}</div>`;
      return;
    }
    const priced = EV.events.map((e) => ({ e, r: priceIt(e.scenario, e.sector_effects) }));
    if (holdings.length) priced.sort((a, b) => Math.abs(b.r.gbp) - Math.abs(a.r.gbp));
    list.innerHTML = priced.map(({ e, r }) => {
      const maxAbs = Math.max(1, ...r.lines.map((l) => Math.abs(l.gbp)));
      const hits = r.lines.filter((l) => Math.abs(l.gbp) >= 1).slice(0, 4).map((l) => `<div class="hit"><span>${esc(l.h.name)}</span><b class="${l.gbp >= 0 ? "up" : "down"}">${gbp(l.gbp, true)}</b>
        <span class="bar"><i class="${l.gbp >= 0 ? "up" : "down"}" style="width:${(Math.abs(l.gbp) / maxAbs) * 100}%"></i></span></div>`).join("");
      const scen = Object.entries(e.scenario).filter(([, v]) => v).map(([k, v]) => `<span>${FL[k]} ${pc(v)}</span>`)
        .concat(e.sector_effects.map((s) => `<span title="${esc(s.why)}">${esc(U.sectors[s.sector])} ${pc(s.pct)}</span>`)).join("");
      return `<article class="ev ${holdings.length && r.pct <= -1 ? "bad" : ""}">
        <div>
          <div class="tags"><span class="tag">${CAT[e.category] || "World"}</span><span class="tag ${e.status}">${STATUS[e.status] || ""}</span>${e.confidence === "unverified" ? '<span class="tag unverified">Unverified reports</span>' : ""}</div>
          <h3>${esc(e.title)}</h3>
          <p class="pe">${esc(e.plain_english)}</p>
          <div class="scen" aria-label="If it escalates over about two weeks">${scen}</div>
          <details><summary>What is happening, and the sources</summary>
            <p>${esc(e.detail)}</p>${e.links?.length ? `<p><b>Sources</b></p><ul class="src">${e.links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.title)}</a> <span>${esc(l.name)}</span></li>`).join("")}</ul>` : `<p><b>Sources:</b> ${e.sources.map(esc).join(", ")}</p>`}<p><b>What to watch:</b> ${esc(e.watch)}</p>
            ${e.sector_effects.length ? `<p>${e.sector_effects.map((s) => `<b>${esc(U.sectors[s.sector])}:</b> ${esc(s.why)}`).join("<br>")}</p>` : ""}</details>
        </div>
        <div class="impact">
          ${holdings.length ? `<div class="lab">Your ISA if it escalates</div>
          <div class="big ${r.gbp >= 0 ? "up" : "down"}">${gbp(r.gbp, true)}</div><div class="pc">${pc(r.pct)} of ${gbp(r.total)}</div>${hits || '<p class="muted small">Barely affects your holdings.</p>'}`
          : `<div class="lab">Your ISA</div><p class="muted small" style="margin-top:8px">Add your holdings above to see what this could mean for you, in pounds.</p>`}
        </div></article>`;
    }).join("");
  }

  async function getEvents() {
    try { EV = await (await fetch("/api/isa/events", { cache: "no-store" })).json(); } catch { EV = { events: [], enabled: true }; }
    const n = EV.events?.length || 0;
    $("#isa-eyebrow").textContent = n ? `${EV.generated ? `Updated ${new Date(EV.generated).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} · ` : ""}${n} world event${n > 1 ? "s" : ""} that could move UK portfolios` : "World events, priced every hour";
    $("#ev-updated").textContent = EV.generated ? `Updated ${new Date(EV.generated).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · scenarios are "if it gets worse over about two weeks", not forecasts${EV.model ? ` · ${EV.model}` : ""}` : "";
    renderEvents();
  }

  async function init() {
    U = await (await fetch("/api/isa/universe")).json();
    const groups = [["Funds, ETFs & trusts", (h) => /eq$|bonds|gold|multi/.test(h.sector) || /SMT|FCIT|CTY|EQQQ/.test(h.sym)], ["Shares", () => true]];
    const used = new Set();
    $("#add-sel").innerHTML = `<option value="">Choose a holding…</option>` + groups.map(([label, test]) => {
      const opts = U.holdings.filter((h) => !used.has(h.sym) && test(h)).sort((a, b) => a.name.localeCompare(b.name));
      opts.forEach((h) => used.add(h.sym));
      return `<optgroup label="${label}">${opts.map((h) => `<option value="${h.sym}">${esc(h.name)}</option>`).join("")}</optgroup>`;
    }).join("");
    load();
    if (!Array.isArray(holdings)) { holdings = U.sample.map((x) => [...x]); }
    holdings = holdings.filter(([s]) => bySym(s));
    renderRows(); renderStress(); renderEvents();
    syncAccount();
    $("#method").textContent = `How the pounds are worked out: each holding's sensitivity to world shares, oil, gold, the pound and UK gilts is measured from weekly prices over five years (${U.method?.replace(/^Weekly log returns over 5 years, /, "") ?? ""}; measured ${U.betasGenerated ? new Date(U.betasGenerated).toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : ""}). Claude's scenario for an event sets how far each of those would move; a few events add a sector-specific effect. These are estimates from past behaviour, not predictions: real moves can be larger, smaller or opposite. Information only, not financial advice.`;
    getEvents(); setInterval(getEvents, 5 * 60_000);
  }
  init().catch((e) => { $("#events-list").innerHTML = `<div class="ev-empty">Could not load: ${esc(e.message)}</div>`; });
})();
