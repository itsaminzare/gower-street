// Records a short tour of the LIVE site for the promo videos: the website hero, then the app's pages.
// Read-only: it never approves, rejects, runs or asks anything. Captions are logged as timestamps
// (marks.json) and drawn later by assemble-promo.mjs.
// usage: node scripts/media/record-tour.mjs <outdir> [width=1920] [height=1080]   (needs playwright-core and Chrome)
import { chromium } from "playwright-core";
import fs from "node:fs";

const [OUT, W = 1920, H = 1080] = process.argv.slice(2);
// TOUR_BASE records from another server (e.g. a local preview of an undeployed version)
const B = process.env.TOUR_BASE || "https://gowerstreet.co.uk";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", args: ["--force-device-scale-factor=1", "--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu-rasterization"] });
// Warm the server and the browser cache first, so the recording doesn't show loading screens
{ const w = await browser.newPage(); await w.goto(B + "/app", { waitUntil: "networkidle", timeout: 120_000 }); await w.close(); }

const ctx = await browser.newContext({ viewport: { width: +W, height: +H }, recordVideo: { dir: OUT, size: { width: +W, height: +H } } });
const t0 = Date.now();
await ctx.addInitScript(() => {
  try { for (const z of ["HORMUZ", "BAB", "SUEZ", "CAPE"]) localStorage.setItem("gst-view2-" + z, "ours"); for (const v of ["overview", "ships", "alerts", "desk", "markets", "news", "research"]) localStorage.setItem("gst-tip-" + v, "1"); } catch {}
  addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = `#demo-cur{position:fixed;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:rgba(255,255,255,.28);border:2.5px solid #fff;
      box-shadow:0 0 0 1.5px rgba(4,19,13,.55),0 4px 14px rgba(0,0,0,.25);z-index:2147483647;pointer-events:none;transition:transform .15s}
      #demo-cur.down{transform:scale(.7);background:rgba(16,185,129,.55)}`;
    document.head.append(st);
    const cur = Object.assign(document.createElement("div"), { id: "demo-cur" });
    cur.style.left = innerWidth * 0.62 + "px"; cur.style.top = innerHeight * 0.7 + "px";
    document.documentElement.append(cur); // outside <body>, so the camera zoom doesn't scale it
    addEventListener("mousemove", (e) => { cur.style.left = e.clientX + "px"; cur.style.top = e.clientY + "px"; }, true);
    addEventListener("mousedown", () => cur.classList.add("down"), true);
    addEventListener("mouseup", () => cur.classList.remove("down"), true);
  });
});
// LOCAL_IMG=<repo>/public/img serves the website's product screenshots from this checkout, so a recording
// made before a deploy already shows the images that deploy will ship
if (process.env.LOCAL_IMG) await ctx.route("**/img/*.png", (r) => r.fulfill({ path: `${process.env.LOCAL_IMG}/${new URL(r.request().url()).pathname.split("/").pop()}`, contentType: "image/png" }));
const page = await ctx.newPage(); page.setDefaultTimeout(20_000);
const marks = {}, caps = [];
const mark = (n) => { marks[n] = (Date.now() - t0) / 1000; };
const caption = (text, sub = "") => caps.push({ t: (Date.now() - t0) / 1000, text, sub });
const glide = async (sel, steps = 22) => { const el = await page.$(sel); const b = el && await el.boundingBox(); if (!b) return null; await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps }); return el; };
// A real mouse click at the element's centre (after gliding there), so the cursor is seen doing it
const click = async (sel) => { const el = await glide(sel); if (el) { await sleep(220); await page.mouse.down(); await sleep(90); await page.mouse.up(); } else console.log("not found:", sel); };
// Camera: scale the page so one element fills the frame; the browser re-renders text sharply
const zoomTo = (sel, s) => page.evaluate(([sel, s]) => {
  const b = document.body; b.style.transformOrigin = "0 0"; b.style.transition = "none";
  const prev = b.style.transform; b.style.transform = "none";
  const r = sel ? document.querySelector(sel)?.getBoundingClientRect() : null; b.offsetHeight; b.style.transform = prev; b.offsetHeight;
  b.style.transition = "transform 1.1s cubic-bezier(.4,0,.2,1)";
  if (!r || s === 1) { b.style.transform = "none"; return; }
  const W = innerWidth, H = innerHeight, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const tx = Math.min(0, Math.max(W - s * W, W / 2 - s * cx)), ty = Math.min(0, Math.max(H - s * H, H / 2 - s * cy));
  b.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
}, [sel, s]);

// ---- 1. the website hero (the liquid background moving)
await page.goto(B + "/", { waitUntil: "networkidle" }); await sleep(1800);
mark("heroStart"); await sleep(4200);
await glide(".hero .btn-primary", 26); await sleep(500); mark("heroEnd");

// ---- 2. the app (load off-camera, then tour)
await page.goto(B + "/app#/overview", { waitUntil: "domcontentloaded" });
await page.waitForSelector(".rk-tile"); await sleep(9000);
await page.evaluate(() => { for (const m of Object.values(window.GST.maps)) m.setMaxZoom(10); });
mark("appStart");
caption("What matters right now, in plain English", "The riskiest chokepoint and why, then a rating for each one");
await sleep(600); await zoomTo("#now .now-l", 1.3); await sleep(2300); await zoomTo("#riskbar", 1.45); await sleep(1500);
await glide('.rk-tile[data-z="HORMUZ"]', 24); await sleep(1300);
await zoomTo(null, 1); await sleep(900);

caption("Every tanker, tracked live", "AIS ship positions on a nautical chart, with the shipping lanes outlined");
await click('.rk-tile[data-z="HORMUZ"]'); await sleep(1300);
// The Cape route has the most ships on free AIS: show it, then glide in towards Cape Town
await click("#p-bab .zone-tabs button[data-z=\"CAPE\"]"); await sleep(1200);
await page.evaluate(() => window.GST.maps.CAPE.flyTo([-34.15, 18.55], 8.5, { duration: 2.4 })); await sleep(3400);

caption("Alerts the moment something changes", "Ships going dark · GPS jamming · sanctioned tankers · transit collapses");
await click('.sb-nav a[data-view="alerts"]'); await sleep(1200);
await glide("#alerts .alert .kind", 20); await sleep(2400);

caption("Claude proposes. Code checks. A human approves.", "Every trade priced, risk-limited and logged");
await click('.sb-nav a[data-view="desk"]'); await sleep(1400);
const prop = await page.$("#desk .idea.proposed") ? "#desk .idea.proposed" : "#desk .idea";
await zoomTo(prop, 1.3); await sleep(1800); await glide(prop + " .act", 20); await sleep(2000);
await zoomTo(null, 1); await sleep(800);

caption("Tested on 20 past crises, after costs", "Out of sample, including where it failed");
await click('.sb-nav a[data-view="research"]'); await sleep(1200);
await click('#page-research [data-tool="research"]'); await sleep(2600);
await page.evaluate(() => document.getElementById("tm-body").scrollTo({ top: 520, behavior: "smooth" })); await sleep(2600);
mark("end");

await ctx.close(); await browser.close();
const file = fs.readdirSync(OUT).find((f) => f.endsWith(".webm"));
fs.writeFileSync(`${OUT}/marks.json`, JSON.stringify({ ...marks, caps, file, width: +W, height: +H }, null, 1));
console.log("recorded", file, JSON.stringify(marks));
