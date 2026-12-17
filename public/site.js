// Copyright (c) 2026 Mohammadamin Zare, University College London. All rights reserved. See LICENSE.
// Website behaviour: nav state, reveal-on-scroll, the product tour, and live numbers from /api/summary.
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // Nav: glass background once the page scrolls; burger menu on phones
  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("scrolled", scrollY > 10);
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
    const u = $("#tour-url"); if (u) u.textContent = "gower-street-terminal-sg.onrender.com" + (b.dataset.img.includes("isa") ? "/isa" : "/app");
  }));

  // Live numbers (homepage only)
  const strip = $("#live-strip"), zonesEl = $("#zones");
  if (!strip && !zonesEl) return;
  const LVL = { high: "High risk", elevated: "Elevated", normal: "Normal" };
  const pct = (x) => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(0) + "%";
  async function load() {
    let d;
    try { const r = await fetch("/api/summary", { cache: "no-store" }); if (!r.ok) throw 0; d = await r.json(); }
    catch { if (strip) strip.innerHTML = `<span class="chip">Live data is waking up. <a href="/app" style="margin-left:4px">Open the terminal →</a></span>`; return; }
    const worst = d.zones.find((z) => z.level === "high") || d.zones.find((z) => z.level === "elevated");
    if (worst) { $("#hero-dot").classList.toggle("red", worst.level === "high"); $("#hero-eyebrow").textContent = `Live · ${worst.name}: ${LVL[worst.level].toLowerCase()}`; }
    if (strip) {
      const chips = d.zones.filter((z) => z.level !== "normal").slice(0, 2).map((z) =>
        `<a class="chip" href="/app#/ships"><span class="lvl ${z.level}">${LVL[z.level]}</span><b>${esc(z.name)}</b>${z.tankerChangePct != null ? `<span class="n ${z.tankerChangePct < 0 ? "down" : "up"}">${pct(z.tankerChangePct)}</span> tankers` : ""}</a>`);
      if (d.brent) chips.push(`<a class="chip" href="/app#/markets"><b>Brent</b><span class="n">$${d.brent.price.toFixed(2)}</span><span class="n ${d.brent.pct < 0 ? "down" : "up"}">${d.brent.pct < 0 ? "▼" : "▲"} ${Math.abs(d.brent.pct).toFixed(2)}%</span></a>`);
      chips.push(`<a class="chip" href="/app#/ships"><b class="n">${d.ships}</b> ships tracked${d.demo ? " (simulated)" : ""}</a>`);
      strip.innerHTML = chips.join("");
    }
    if (zonesEl) {
      zonesEl.innerHTML = d.zones.map((z) => `<a class="zcard ${z.level} reveal in" href="/app#/ships">
        <div class="top"><h3>${esc(z.name)}</h3><span class="lvl ${z.level}">${LVL[z.level]}</span></div>
        <div class="big ${z.tankerChangePct != null && z.tankerChangePct <= -15 ? "down" : ""}">${z.tankerChangePct != null ? pct(z.tankerChangePct) : "–"}</div>
        <div class="lab">tanker transits vs 90-day average</div>
        <div class="meta"><span><b>${z.ships}</b> ships</span><span><b>${z.alerts24h}</b> alerts 24 h</span></div></a>`).join("");
      $("#zones-updated").textContent = `Updated ${new Date(d.updated).toUTCString().slice(17, 22)} UTC · transits from IMF PortWatch, ships from live AIS${d.demo ? " (simulated in this demo)" : ""}.`;
    }
  }
  load(); setInterval(load, 60_000);
})();
