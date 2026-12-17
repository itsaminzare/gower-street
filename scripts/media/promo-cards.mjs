// Graphics for the promo videos: closing card, caption overlays, and (LinkedIn 4:5) the opening hook and frame.
// Backgrounds are still frames of the site's liquid green shader (public/liquid.js).
// usage: node scripts/media/promo-cards.mjs <recdir> <wide|li>   (reads <recdir>/marks.json; writes <recdir>/gfx-<format>/)
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const [DIR, FMT = "wide"] = process.argv.slice(2);
const ROOT = process.env.GST_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const LIQUID = fs.readFileSync(path.join(ROOT, "public/liquid.js"), "utf8");
const OUT = `${DIR}/gfx-${FMT}`; fs.mkdirSync(OUT, { recursive: true });
const { caps } = JSON.parse(fs.readFileSync(`${DIR}/marks.json`, "utf8"));
const W = FMT === "li" ? 1080 : 1920, H = FMT === "li" ? 1350 : 1080;
const FONT = `<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=block" rel="stylesheet">`;
const base = `*{margin:0;box-sizing:border-box} body{width:${W}px;overflow:hidden;font-family:Inter,sans-serif;color:#fff;position:relative}
  canvas.liquid{position:absolute;inset:0;width:100%;height:100%;display:block}
  .shade{position:absolute;inset:0} .in{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
  .wm{font-weight:700;letter-spacing:-.055em} .k{font:700 ${FMT === "li" ? 30 : 34}px Inter,sans-serif;letter-spacing:-.04em;color:#86efac}`;
const liquidBg = (seed, t, shade) => `<canvas class="liquid" data-seed="${seed}" data-start="${t}"></canvas><div class="shade" style="background:${shade}"></div>`;

const pages = [];
const closeBody = (s) => `${liquidBg(23.9, 70, "radial-gradient(ellipse 70% 60% at 50% 50%, rgba(2,22,14,.78), rgba(2,22,14,.35))")}
  <div class="in">
    <div class="wm" style="font-size:${96 * s}px">gowerstreet</div>
    <div class="k" style="margin-top:${10 * s}px">terminal · live now</div>
    <div style="font:600 ${40 * s}px Inter;margin-top:${80 * s}px">gower-street-terminal-sg.onrender.com</div>
    <div style="font:500 ${28 * s}px Inter;color:rgba(236,253,245,.8);margin-top:${16 * s}px">github.com/itsaminzare/gower-street</div>
    <div style="font:500 ${24 * s}px Inter;color:rgba(236,253,245,.7);margin-top:${80 * s}px">Built by Mohammadamin Zare · University College London</div>
    <div style="font:500 ${18 * s}px Inter;color:rgba(236,253,245,.5);margin-top:${14 * s}px">Paper trading only · not investment advice</div>
  </div>`;
pages.push(["close.png", H, closeBody(FMT === "li" ? 0.86 : 1), true]);

if (FMT === "wide") {
  // Lower-third caption pills
  caps.filter((c) => c.text).forEach((c, i) => pages.push([`cap${i}.png`, 230, `<div style="height:230px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:20px">
    <div style="background:rgba(4,19,13,.9);border:1px solid rgba(134,239,172,.35);border-radius:26px;padding:20px 40px 22px;box-shadow:0 18px 50px rgba(0,0,0,.35);text-align:center;max-width:1500px">
      <div style="font:600 40px/1.15 Inter;letter-spacing:-.02em">${c.text}</div>
      ${c.sub ? `<div style="font:500 23px/1.3 Inter;color:#a7d7c0;margin-top:8px">${c.sub}</div>` : ""}</div></div>`, false, true]));
} else {
  // 4:5 frame: wordmark band on top, footage window, caption band, URL
  pages.push(["bg.png", H, `${liquidBg(5.3, 40, "linear-gradient(rgba(2,22,14,.55), rgba(2,22,14,.82))")}
    <div style="position:absolute;top:0;left:0;right:0;height:196px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px">
      <div class="wm" style="font-size:54px">gowerstreet</div><div class="k" style="font-size:24px">terminal</div></div>
    <div style="position:absolute;left:0;top:194px;width:${W}px;height:814px;background:#000;border-top:2px solid rgba(134,239,172,.45);border-bottom:2px solid rgba(134,239,172,.45)"></div>
    <div style="position:absolute;bottom:26px;width:${W}px;text-align:center;font:500 20px Inter;color:rgba(236,253,245,.6)">gower-street-terminal-sg.onrender.com</div>`, true]);
  caps.filter((c) => c.text).forEach((c, i) => pages.push([`cap${i}.png`, 300, `<div style="height:300px;display:flex;flex-direction:column;align-items:center;padding-top:22px;text-align:center">
    <div style="width:64px;height:4px;border-radius:2px;background:#34d399;margin-bottom:18px"></div>
    <div style="font:600 44px/1.15 Inter;letter-spacing:-.02em;max-width:960px">${c.text}</div>
    ${c.sub ? `<div style="font:500 25px/1.3 Inter;color:#a7d7c0;margin-top:12px;max-width:960px">${c.sub}</div>` : ""}</div>`, false, true]));
  pages.push(["open.png", H, `${liquidBg(0, 30, "radial-gradient(ellipse 80% 60% at 50% 45%, rgba(2,22,14,.8), rgba(2,22,14,.35))")}
    <div class="in">
      <div style="font:700 70px/1.12 Inter;letter-spacing:-.035em;max-width:920px">When a tanker is hit in the Strait of Hormuz,</div>
      <div style="font:700 70px/1.12 Inter;letter-spacing:-.035em;max-width:920px;color:#86efac;margin-top:10px">what should a trader do?</div>
      <div class="wm" style="font-size:60px;margin-top:130px">gowerstreet</div>
    </div>`, true]);
}

const b = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
for (const [name, h, body, liquid, transparent] of pages) {
  const p = await b.newPage({ viewport: { width: W, height: h } });
  await p.emulateMedia({ reducedMotion: "reduce" }); // liquid draws a single still frame
  await p.setContent(`<!doctype html><html><head>${FONT}<style>${base} body{height:${h}px;background:${transparent ? "transparent" : "#04130d"}}</style></head><body>${body}${liquid ? `<script>${LIQUID}</script>` : ""}</body></html>`, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(liquid ? 900 : 100);
  await p.screenshot({ path: `${OUT}/${name}`, omitBackground: !!transparent }); await p.close(); console.log("wrote", name);
}
await b.close();
