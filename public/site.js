// Copyright (c) 2026 Mohammadamin Zare, University College London. All rights reserved. See LICENSE.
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

  // Account link in the menu, only once accounts are switched on
  fetch("/api/auth/config", { credentials: "same-origin" }).then((r) => r.json()).then((c) => {
    const links = $(".nav-links"); if (!c.enabled || !links) return;
    const a = document.createElement("a");
    a.href = "/account"; a.textContent = c.signedIn ? "Account" : "Sign in";
    if (location.pathname === "/account") a.classList.add("on");
    if (c.signedIn) a.classList.add("m-only"); // on wider screens the "Hi, name" button is the way in
    a.addEventListener("click", () => nav.classList.remove("open"));
    links.append(a);
    // Signed in: say so next to the main button, so the account is always one click away
    const cta = $(".nav-cta");
    if (c.signedIn && cta) {
      const me = document.createElement("a");
      me.className = "nav-me"; me.href = "/account";
      me.textContent = c.firstName ? `Hi, ${c.firstName}` : "My account";
      me.title = "Your account";
      cta.prepend(me);
    }
  }).catch(() => {});

  // Live: this week's world events from the ISA scan (homepage only)
  const strip = $("#live-strip");
  if (!strip) return;
  const STATUS = { escalating: "Escalating", developing: "Developing", easing: "Easing", steady: "Steady" };
  async function load() {
    let d;
    try { const r = await fetch("/api/isa/events", { cache: "no-store" }); if (!r.ok) throw 0; d = await r.json(); } catch { d = null; }
    const ev = (d && d.events) || [];
    if (!ev.length) { strip.innerHTML = `<a class="chip" href="/isa#events">This week's world events are being read. See them on My ISA →</a>`; return; }
    $("#hero-eyebrow").textContent = `${d.generated ? `Updated ${new Date(d.generated).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} · ` : ""}${ev.length} world event${ev.length === 1 ? "" : "s"} priced for UK investors`;
    strip.innerHTML = ev.slice(0, 3).map((e) =>
      `<a class="chip" href="/isa#events"><span class="lvl ${e.status === "escalating" ? "high" : e.status === "developing" ? "elevated" : "normal"}">${esc(STATUS[e.status] || e.status || "")}</span><b>${esc(e.title)}</b></a>`).join("");
  }
  load(); setInterval(load, 300_000);
})();
