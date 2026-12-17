// Copyright (c) 2026 Mohammadamin Zare, University College London. All rights reserved. See LICENSE.
// Measures how each ISA holding moves with the market factors (world shares, oil, gold, the pound, gilts).
// Five years of weekly prices from Yahoo Finance; one multiple regression per holding.
// Writes public-data/isa-betas.json, which the server and the ISA page read. Re-run every few months:
//   node scripts/isa-betas.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FACTORS, HOLDINGS } from "../src/isa-universe.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36" };

async function weekly(sym) {
  for (const host of ["query1", "query2"]) {
    try {
      const r = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=5y&interval=1wk`, { headers: UA });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json(), res = j.chart?.result?.[0];
      if (!res) throw new Error("no data");
      const closes = res.indicators?.adjclose?.[0]?.adjclose || res.indicators?.quote?.[0]?.close || [];
      const m = new Map();
      // Key by ISO week start (Monday) so series from different exchanges line up
      (res.timestamp || []).forEach((t, i) => {
        if (closes[i] == null) return;
        const d = new Date(t * 1000); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
        m.set(d.toISOString().slice(0, 10), closes[i]);
      });
      return m;
    } catch (e) { if (host === "query2") throw new Error(`${sym}: ${e.message}`); }
  }
}

const returns = (m) => { const k = [...m.keys()].sort(), out = new Map(); for (let i = 1; i < k.length; i++) out.set(k[i], Math.log(m.get(k[i]) / m.get(k[i - 1]))); return out; };

// Solve (X'X + λI) b = X'y by Gaussian elimination (tiny ridge keeps it stable; intercept unpenalised)
function ols(X, y) {
  const p = X[0].length, A = Array.from({ length: p }, () => new Array(p + 1).fill(0));
  X.forEach((row, i) => { for (let a = 0; a < p; a++) { A[a][p] += row[a] * y[i]; for (let b = 0; b < p; b++) A[a][b] += row[a] * row[b]; } });
  for (let a = 1; a < p; a++) A[a][a] += 1e-6 * X.length;
  for (let c = 0; c < p; c++) {
    let piv = c; for (let r = c + 1; r < p; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    for (let r = 0; r < p; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= p; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((row, i) => row[p] / row[i]);
}

const fac = {};
for (const f of FACTORS) fac[f.id] = returns(await weekly(f.proxy));
const out = {};
for (const h of HOLDINGS) {
  let r;
  try { r = returns(await weekly(h.sym)); } catch (e) { console.warn("skip", e.message); continue; }
  const weeks = [...r.keys()].filter((w) => FACTORS.every((f) => fac[f.id].has(w)));
  const X = weeks.map((w) => [1, ...FACTORS.map((f) => fac[f.id].get(w))]), y = weeks.map((w) => r.get(w));
  if (weeks.length < 60) { console.warn("skip", h.sym, "only", weeks.length, "weeks"); continue; }
  const b = ols(X, y);
  const fit = X.map((row) => row.reduce((s, x, i) => s + x * b[i], 0)), mean = y.reduce((s, v) => s + v, 0) / y.length;
  const ssr = y.reduce((s, v, i) => s + (v - fit[i]) ** 2, 0), sst = y.reduce((s, v) => s + (v - mean) ** 2, 0);
  const vol = Math.sqrt(y.reduce((s, v) => s + (v - mean) ** 2, 0) / (y.length - 1) * 52);
  out[h.sym] = { ...Object.fromEntries(FACTORS.map((f, i) => [f.id, +b[i + 1].toFixed(3)])), r2: +(1 - ssr / sst).toFixed(2), weeks: weeks.length, vol: +vol.toFixed(3) };
  console.log(h.sym.padEnd(8), FACTORS.map((f) => `${f.id} ${out[h.sym][f.id].toFixed(2)}`).join("  "), "R²", out[h.sym].r2);
}
// Weak fits (low R², e.g. a share driven by its own news, or bad price data) are pulled towards the typical
// values of their sector, measured from the well-fitting members (R² >= 0.2): final = w*own + (1-w)*sector.
const sectorOf = Object.fromEntries(HOLDINGS.map((h) => [h.sym, h.sector]));
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const ANCHOR = { globaleq: "VWRL.L", usaeq: "VUSA.L", ukeq: "ISF.L", bonds: "IGLT.L", gold: "SGLN.L" };
for (const [sym, b] of Object.entries(out)) {
  const w = Math.min(1, Math.max(0.35, b.r2 / 0.25));
  if (w >= 1) continue;
  const same = Object.entries(out).filter(([s]) => s !== sym && sectorOf[s] === sectorOf[sym]);
  const good = same.filter(([, x]) => x.r2 >= 0.2), peers = good.length ? good : same;
  const anchor = ANCHOR[sectorOf[sym]] && out[ANCHOR[sectorOf[sym]]];
  const prior = Object.fromEntries(FACTORS.map((f) => [f.id, peers.length ? median(peers.map(([, x]) => x[f.id])) : anchor ? anchor[f.id] : f.id === "world" ? 0.6 : 0]));
  for (const f of FACTORS) b[f.id] = +(w * b[f.id] + (1 - w) * prior[f.id]).toFixed(3);
  b.shrunk = +(1 - w).toFixed(2);
}
const file = path.join(root, "public-data", "isa-betas.json");
fs.writeFileSync(file, JSON.stringify({ generated: new Date().toISOString(), method: "Weekly log returns over 5 years, one multiple regression per holding on the five factors; weak fits pulled towards their sector. Source: Yahoo Finance.", factors: FACTORS, betas: out }, null, 1));
console.log(`wrote ${Object.keys(out).length}/${HOLDINGS.length} holdings to ${file}`);
