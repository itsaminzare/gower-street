// Copyright (c) 2026 Mohammadamin Zare, University College London. All rights reserved. See LICENSE.
const getEvents = () => fetch("/api/isa/events", { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
if (document.getElementById("live-strip")) { window.gsEvents = getEvents(); window.gsEvents.catch(() => {}); }
// Website behaviour: nav state, reveal-on-scroll, the product tour, and this week's events from /api/isa/events.
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // Nav: glass background once the page scrolls; burger menu on phones
  const nav = $("#nav");
  const intro = document.querySelector(".hero.intro");
  const onScroll = () => {
    nav.classList.toggle("scrolled", scrollY > (intro ? innerHeight * 0.9 : 10));
    if (intro) nav.classList.toggle("at-intro", scrollY < innerHeight * 0.35);
  };
  addEventListener("scroll", onScroll, { passive: true }); onScroll();
  const burger = $(".nav-burger");
  burger?.addEventListener("click", () => { const o = nav.classList.toggle("open"); burger.setAttribute("aria-expanded", String(o)); });
  document.querySelectorAll(".nav-links a").forEach((a) => {
    a.addEventListener("click", () => nav.classList.remove("open"));
    if (a.getAttribute("href") === location.pathname) a.classList.add("on");
  });

  // Reveal sections as they scroll into view
  const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" }) : null;
  document.querySelectorAll(".reveal").forEach((el, i) => { if (io) { el.style.transitionDelay = `${(i % 4) * 70}ms`; io.observe(el); } else el.classList.add("in"); });

  // Product tour tabs
  const tabs = document.querySelectorAll(".tour-tabs button");
  tabs.forEach((b) => b.addEventListener("click", () => {
    tabs.forEach((t) => t.classList.toggle("on", t === b));
    $("#tour-img").src = b.dataset.img; $("#tour-cap").textContent = b.dataset.cap;
    const u = $("#tour-url"); if (u) u.textContent = "gowerstreet.co.uk" + (b.dataset.img.includes("isa") ? "/isa" : "/app");
  }));

  // Account, only once accounts are switched on. Desktop: a plain "Sign in" (or "Hi, name") link on the right,
  // just before the main button, as most sites do. Phones: the same link at the end of the burger menu.
  fetch("/api/auth/config", { credentials: "same-origin" }).then((r) => r.json()).then((c) => {
    const links = $(".nav-links"), cta = $(".nav-cta"); if (!c.enabled || !links || !cta) return;
    const label = c.signedIn ? (c.firstName ? `Hi, ${c.firstName}` : "Account") : "Sign in";
    const make = (cls) => {
      const a = document.createElement("a");
      a.href = "/account"; a.className = cls; a.textContent = label;
      if (location.pathname === "/account") a.classList.add("on");
      a.addEventListener("click", () => nav.classList.remove("open"));
      return a;
    };
    cta.prepend(make("nav-signin"));
    links.append(make("m-only"));
  }).catch(() => {});

  // Live: this week's world events from the ISA scan (homepage only)
  const strip = $("#live-strip");
  if (!strip) return;
  const STATUS = { escalating: "Escalating", developing: "Developing", easing: "Easing", steady: "Steady" };
  let first = window.gsEvents; // shared with the event cards below, so the page asks for it once
  async function load() {
    let d;
    const req = first || getEvents(); first = null;
    try { d = await req; } catch { d = null; }
    const ev = (d && d.events) || [];
    if (!ev.length) { strip.innerHTML = `<a class="chip" href="/isa#events">This week's world events are being read. See them on My ISA →</a>`; return; }
    $("#hero-eyebrow").textContent = `${d.generated ? `Updated ${new Date(d.generated).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} · ` : ""}${ev.length} world event${ev.length === 1 ? "" : "s"} priced for UK investors`;
    strip.innerHTML = ev.slice(0, 3).map((e) =>
      `<a class="chip" href="/isa#events"><span class="lvl ${e.status === "escalating" ? "high" : e.status === "developing" ? "elevated" : "normal"}">${esc(STATUS[e.status] || e.status || "")}</span><b>${esc(e.title)}</b></a>`).join("");
  }
  load(); setInterval(load, 300_000);
})();

// Home: the top event of the week, priced live for the example ISA (falls back to the screenshot)
(() => {
  const box = document.getElementById("hero-ev"); if (!box) return;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const gbp = (v, sign) => (sign && v > 0 ? "+" : v < 0 ? "−" : "") + "£" + Math.abs(v).toLocaleString("en-GB", { maximumFractionDigits: Math.abs(v) < 10 ? 2 : 0 });
  const pc = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "%";
  const STATUS = { escalating: "Escalating", developing: "Developing", easing: "Easing", steady: "Steady" };
  const CAT = { conflict: "Conflict", shipping: "Shipping", trade: "Trade", sanctions: "Sanctions", central_bank: "Interest rates", politics: "Politics", energy: "Energy", other: "World" };
  const FL = { world: "World shares", oil: "Oil", gold: "Gold", gbp: "£ vs $", gilts: "Gilts" };
  Promise.all([fetch("/api/isa/universe").then((r) => r.json()), window.gsEvents || getEvents()]).then(([U, EV]) => {
    if (!EV.events?.length || !U.sample?.length) return;
    const price = (e) => {
      const lines = U.sample.map(([sym, val]) => { const h = U.holdings.find((x) => x.sym === sym); if (!h) return null;
        let m = 0; for (const f of U.factors) m += (h.beta[f.id] || 0) * (e.scenario[f.id] || 0);
        for (const s of e.sector_effects || []) if (s.sector === h.sector) m += s.pct;
        return { h, gbp: (val * m) / 100 }; }).filter(Boolean);
      const total = U.sample.reduce((a, [, v]) => a + v, 0), sum = lines.reduce((a, l) => a + l.gbp, 0);
      return { lines: lines.sort((a, b) => Math.abs(b.gbp) - Math.abs(a.gbp)), gbp: sum, pct: (sum / total) * 100, total };
    };
    const card = ({ e, r }) => {
      const max = Math.max(1, ...r.lines.map((l) => Math.abs(l.gbp)));
      const hits = r.lines.filter((l) => Math.abs(l.gbp) >= 1).slice(0, 4).map((l) => `<div class="hit"><span>${esc(l.h.name)}</span><b class="${l.gbp >= 0 ? "up" : "down"}">${gbp(l.gbp, true)}</b><span class="bar"><i class="${l.gbp >= 0 ? "up" : "down"}" style="width:${(Math.abs(l.gbp) / max) * 100}%"></i></span></div>`).join("");
      const scen = Object.entries(e.scenario).filter(([, v]) => v).map(([k, v]) => `<span>${FL[k] || k} ${pc(v)}</span>`).join("");
      return `<article class="ev hero-ev"><div>
          <div class="tags"><span class="tag">${CAT[e.category] || "World"}</span><span class="tag ${e.status}">${STATUS[e.status] || ""}</span></div>
          <h3>${esc(e.title)}</h3><p class="pe">${esc(e.plain_english)}</p><div class="scen">${scen}</div></div>
        <div class="impact"><div class="lab">The example ISA if it escalates</div><div class="big ${r.gbp >= 0 ? "up" : "down"}">${gbp(r.gbp, true)}</div><div class="pc">${pc(r.pct)} of ${gbp(r.total)}</div>${hits}</div></article>`;
    };
    const all = EV.events.map((e) => ({ e, r: price(e) })).sort((a, b) => Math.abs(b.r.gbp) - Math.abs(a.r.gbp));
    const n = all.length;
    box.innerHTML = `<div class="ev-track">${all.map(card).join("")}</div>` + (n > 1 ? `<div class="ev-nav"><button type="button" data-d="-1" aria-label="Previous event">&larr;</button><span class="ev-count">1 of ${n}</span><button type="button" data-d="1" aria-label="Next event">&rarr;</button></div>` : "");
    const lab = document.getElementById("hero-ev-lab"); if (lab) lab.textContent = `This week's ${n} world events, priced for an example £20,000 ISA`;
    if (n < 2) return;
    const track = box.querySelector(".ev-track"), count = box.querySelector(".ev-count");
    const at = () => Math.round(track.scrollLeft / track.clientWidth);
    const go = (i) => track.scrollTo({ left: ((i + n) % n) * track.clientWidth, behavior: "smooth" });
    track.addEventListener("scroll", () => { count.textContent = `${at() + 1} of ${n}`; }, { passive: true });
    box.querySelectorAll(".ev-nav button").forEach((btn) => btn.addEventListener("click", () => { go(at() + Number(btn.dataset.d)); hold = true; }));
    // moves on by itself every 7 seconds, until the person hovers, touches or uses the arrows
    let hold = matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.addEventListener("mouseenter", () => { hold = true; }); box.addEventListener("mouseleave", () => { hold = false; });
    box.addEventListener("touchstart", () => { hold = true; }, { passive: true });
    setInterval(() => { if (!hold && !document.hidden) go(at() + 1); }, 7000);
  }).catch(() => {});
})();

// Cookie notice. The only cookies are the two that keep an account signed in (strictly necessary), so
// there is nothing to switch off: this says so once, links the privacy policy, and remembers the answer.
(() => {
  const KEY = "gs_cookie_notice";
  try { if (localStorage.getItem(KEY)) return; } catch { return; }
  const bar = document.createElement("div");
  bar.className = "cookie-note"; bar.setAttribute("role", "region"); bar.setAttribute("aria-label", "Cookies");
  bar.innerHTML = `<p>We only use cookies to keep you signed in if you make an account. No advertising or tracking cookies. <a href="/privacy">Privacy policy</a></p><button type="button">OK</button>`;
  bar.querySelector("button").addEventListener("click", () => { try { localStorage.setItem(KEY, "1"); } catch { /* private mode */ } bar.remove(); });
  document.body.append(bar);
})();
