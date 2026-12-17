// Copyright (c) 2026 Mohammadamin Zare, University College London. All rights reserved. See LICENSE.
// The ISA page's engine. A wider news wire (wars, tariffs, sanctions, central banks, elections, energy)
// feeds an event scanner: Claude names the world events that could move UK investors' money and judges,
// for each, how far the market factors would move if it escalates. That is the model's only job.
// The pounds are computed in the visitor's browser from measured sensitivities (public-data/isa-betas.json),
// so a visitor's holdings never leave their device.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bus, fetchText, parseFeed, hashId, log } from "./util.js";
import { structuredCall, analyst } from "./analyst.js";
import { news as chokepointNews } from "./news.js";
import { getAlerts } from "./alerts.js";
import { prices } from "./prices.js";
import { statements } from "./official.js";
import { FACTORS, SECTORS, HOLDINGS, SAMPLE } from "./isa-universe.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJSON = (f) => { try { return JSON.parse(fs.readFileSync(path.join(root, f), "utf8")); } catch { return null; } };
const betas = readJSON("public-data/isa-betas.json");

/** Everything the browser needs to price events against a portfolio (no personal data involved). */
export function universe() {
  return {
    factors: FACTORS, sectors: SECTORS, sample: SAMPLE,
    holdings: HOLDINGS.filter((h) => betas?.betas[h.sym]).map((h) => ({ ...h, beta: betas.betas[h.sym] })),
    betasGenerated: betas?.generated ?? null, method: betas?.method ?? null,
  };
}

// ---------------------------------------------------------------- world news wire
const gnews = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-GB&gl=GB&ceid=GB:en`;
const WORLD_FEEDS = [
  gnews("(war OR missile OR invasion OR ceasefire OR airstrike) (oil OR markets OR shares) when:2d"),
  gnews("(tariff OR tariffs OR \"trade war\" OR export controls) when:2d"),
  gnews("sanctions (Russia OR Iran OR China) (oil OR banks OR markets) when:2d"),
  gnews("(\"Bank of England\" OR \"Federal Reserve\" OR ECB) interest rates when:2d"),
  gnews("(election OR \"snap election\" OR coup OR \"government collapse\") markets when:3d"),
  gnews("(OPEC OR \"oil supply\" OR \"gas supply\" OR pipeline) disruption when:2d"),
  gnews("(Taiwan OR \"South China Sea\") (China OR military) when:2d"),
  gnews("(Ukraine OR Russia) (attack OR offensive OR peace talks) when:2d"),
  gnews("(\"FTSE 100\" OR \"FTSE 250\") shares fall OR rise geopolitical when:2d"),
  gnews("(gilt yields OR sterling OR pound) (Reeves OR budget OR Treasury) when:2d"),
];
export const worldNews = [];
const seen = new Set();
export const isaStatus = { feeds: WORLD_FEEDS.length, ok: 0, lastPoll: null };

async function pollWorld() {
  const results = await Promise.allSettled(WORLD_FEEDS.map((u) => fetchText(u, { timeout: 15000 }).then(parseFeed)));
  const fresh = [];
  for (const r of results) {
    if (r.status !== "fulfilled") continue;
    for (const it of r.value) {
      const i = it.title.lastIndexOf(" - ");
      const title = i > 20 ? it.title.slice(0, i) : it.title, source = it.sourceName || (i > 20 ? it.title.slice(i + 3) : "Google News");
      const key = title.toLowerCase().replace(/[^a-z0-9 ]/g, "").slice(0, 80);
      if (seen.has(key) || Date.now() - it.published.getTime() > 3 * 864e5) continue;
      seen.add(key);
      fresh.push({ id: hashId(key), source, title, url: it.link, published: it.published.toISOString() });
    }
  }
  isaStatus.ok = results.filter((r) => r.status === "fulfilled").length;
  isaStatus.lastPoll = new Date().toISOString();
  if (fresh.length) {
    worldNews.push(...fresh);
    worldNews.sort((a, b) => b.published.localeCompare(a.published));
    worldNews.length = Math.min(worldNews.length, 400);
  }
}

// ---------------------------------------------------------------- event scanner
const LIMIT = { world: 15, oil: 40, gold: 20, gbp: 8, gilts: 8, sector: 15 };
const SYSTEM = `You are the event analyst for an app used by ordinary UK investors with Stocks and Shares ISAs (index funds, FTSE 100 shares, investment trusts). Your job: from a live feed of credited headlines, official statements, shipping-chokepoint alerts and market prices, pick out the world events that could move these investors' money over the next few weeks, and judge how markets would move if each one escalates.

How to work:
- Pick at most 6 events, the ones that matter most for UK investors' portfolios right now. Merge headlines about the same story into one event. Skip stories with no plausible market effect.
- Attribute every claim to its outlet by name ("Reuters reports..."). Official statements are each party's position, not fact. Never invent events that are not in the input.
- source_refs: list the ref of each feed item you relied on (every headline and statement in the input has one, e.g. w12, c3, s5), most important first, 2-6 of them. Only refs that appear in the input.
- The scenario is an escalation case over about two weeks, not a forecast of what will happen: how far each factor would move if the event gets meaningfully worse. Use plain percentages (e.g. oil +8 means Brent 8% higher). Use 0 when a factor would not move. Be realistic and use market history as a guide: most events move world shares by less than 3%.
- Factors: world = global shares in pounds; oil = Brent crude; gold = gold price; gbp = pound against the dollar (+ = stronger pound); gilts = UK government bond prices (they FALL when UK interest rates rise).
- sector_effects: only for extra moves in specific sectors beyond what the factors already capture (e.g. defence +4 on higher military spending, airlines -5 on airspace closures). Keep the list short; leave it empty if the factors cover it.
- plain_english: two or three sentences a non-expert would understand, saying what the event is and why it could matter to a UK ISA. Information only: never tell the reader to buy, sell or hold anything, and never give personal financial advice.
- Naming: always "Persian Gulf" (never "the Gulf" alone or "Arabian Gulf"). Exact quotes keep their original wording.`;

const pct = (desc) => ({ type: "number", description: desc });
const SCHEMA = {
  type: "object", additionalProperties: false, required: ["events"],
  properties: {
    events: {
      type: "array",
      items: {
        type: "object", additionalProperties: false,
        required: ["title", "category", "status", "plain_english", "detail", "sources", "source_refs", "confidence", "scenario", "sector_effects", "watch"],
        properties: {
          title: { type: "string", description: "Short headline for the event, 4-10 words" },
          category: { type: "string", enum: ["conflict", "shipping", "trade", "sanctions", "central_bank", "politics", "energy", "other"] },
          status: { type: "string", enum: ["developing", "escalating", "easing", "steady"] },
          plain_english: { type: "string" },
          detail: { type: "string", description: "2-4 sentences of what is happening, with sources named" },
          sources: { type: "array", items: { type: "string" } },
          source_refs: { type: "array", items: { type: "string" }, description: "The ref of every feed item this event rests on (e.g. w12, c3, s5), most important first" },
          confidence: { type: "string", enum: ["confirmed", "likely", "unverified"] },
          scenario: {
            type: "object", additionalProperties: false, required: ["world", "oil", "gold", "gbp", "gilts"],
            properties: { world: pct("% move in global shares"), oil: pct("% move in Brent"), gold: pct("% move in gold"), gbp: pct("% move in GBP/USD"), gilts: pct("% move in UK gilt prices") },
          },
          sector_effects: {
            type: "array",
            items: { type: "object", additionalProperties: false, required: ["sector", "pct", "why"],
              properties: { sector: { type: "string", enum: Object.keys(SECTORS) }, pct: { type: "number" }, why: { type: "string" } } },
          },
          watch: { type: "string", description: "One sentence: what would show it is escalating or calming down" },
        },
      },
    },
  },
};

const clamp = (v, m) => Math.max(-m, Math.min(m, Number(v) || 0));
export const isa = { events: [], generated: null, running: false, error: null, model: null, restoredFrom: null };
const SAVE = path.join(root, "data", "isa-events.json");
{
  const own = readJSON("data/isa-events.json"), snap = readJSON("public-data/isa-events-snapshot.json");
  const pick = own?.generated ? own : snap;
  if (pick?.events) Object.assign(isa, { events: pick.events, generated: pick.generated, model: pick.model, restoredFrom: pick === snap ? pick.generated : null });
}

export function eventsView() {
  return { events: isa.events, generated: isa.generated, running: isa.running, error: isa.error, model: isa.model,
    enabled: analyst.enabled, restoredFrom: isa.restoredFrom };
}

// Each feed item gets a short ref; Claude cites refs and code turns them into the real links, so no URL is ever written by the model
let refs = new Map();
function input() {
  const hrs = (t) => ((Date.now() - Date.parse(t)) / 36e5).toFixed(1) + "h ago";
  refs = new Map();
  const ref = (p, i, name, title, url) => { const r = p + i; if (/^https?:\/\//.test(url || "")) refs.set(r, { name, title, url }); return r; };
  const world = worldNews.slice(0, 90), ship = chokepointNews.slice(0, 30), official = statements.slice(0, 20);
  return JSON.stringify({
    generated_utc: new Date().toISOString(),
    world_headlines: world.map((n, i) => ({ ref: ref("w", i, n.source, n.title, n.url), outlet: n.source, when: hrs(n.published), title: n.title })),
    shipping_chokepoint_headlines: ship.map((n, i) => ({ ref: ref("c", i, n.source, n.title, n.url), outlet: n.source, when: hrs(n.published), region: n.region, title: n.title })),
    chokepoint_alerts_24h: getAlerts().filter((a) => Date.now() - Date.parse(a.time) < 864e5 && a.severity !== "info").slice(0, 20)
      .map((a) => ({ when: hrs(a.time), severity: a.severity, zone: a.zone, title: a.title, source: a.source })),
    official_statements: official.map((s, i) => ({ ref: ref("s", i, s.org, s.title, s.url), body: s.org, when: hrs(s.published), title: s.title })),
    prices: Object.values(prices).map((p) => ({ name: p.label, price: +p.price?.toFixed(2), day_change_pct: +p.pct?.toFixed(2) })),
    previous_events: isa.events.map((e) => ({ title: e.title, status: e.status })),
  });
}

const runs = { day: "", count: 0, max: 30 };
export async function runEvents(reason = "scheduled") {
  if (!analyst.enabled || isa.running) return;
  if (worldNews.length < 10) { log("isa", "world news not loaded yet; skipping event scan"); return "not-ready"; }
  const day = new Date().toISOString().slice(0, 10);
  if (runs.day !== day) Object.assign(runs, { day, count: 0 });
  if (runs.count >= runs.max) return log("isa", `daily event-scan limit (${runs.max}) reached`);
  runs.count++;
  isa.running = true; isa.error = null;
  try {
    const { data, model } = await structuredCall({ system: SYSTEM, user: `Trigger: ${reason}.\n\nLive feed:\n${input()}`, schema: SCHEMA, maxTokens: 12000 });
    const now = new Date().toISOString();
    isa.events = data.events.slice(0, 6).map(({ source_refs, ...e }) => ({
      ...e,
      links: [...new Set(source_refs || [])].map((r) => refs.get(String(r).trim())).filter(Boolean).slice(0, 8),
      id: hashId(e.title.toLowerCase()),
      scenario: Object.fromEntries(FACTORS.map((f) => [f.id, +clamp(e.scenario[f.id], LIMIT[f.id]).toFixed(1)])),
      sector_effects: e.sector_effects.filter((s) => SECTORS[s.sector]).slice(0, 5).map((s) => ({ ...s, pct: +clamp(s.pct, LIMIT.sector).toFixed(1) })),
    }));
    Object.assign(isa, { generated: now, model, restoredFrom: null });
    fs.mkdirSync(path.dirname(SAVE), { recursive: true });
    fs.writeFileSync(SAVE, JSON.stringify({ events: isa.events, generated: now, model }));
    log("isa", `${isa.events.length} events (${reason}): ${isa.events.map((e) => e.title).join(" | ")}`);
  } catch (e) {
    isa.error = e.message; log("isa", "error:", e.message);
  } finally {
    isa.running = false;
    bus.emit("isa", eventsView());
  }
}

export function startIsa(env) {
  if (!betas) log("isa", "public-data/isa-betas.json missing: run node scripts/isa-betas.mjs");
  pollWorld().catch((e) => log("isa", e.message));
  setInterval(() => pollWorld().catch((e) => log("isa", e.message)), 10 * 60_000);
  if (Number(env.ISA_EVENTS_DAILY_MAX) > 0) runs.max = Number(env.ISA_EVENTS_DAILY_MAX);
  const minutes = Math.max(15, Number(env.ISA_EVENTS_INTERVAL_MIN) || 60);
  // First scan once the feeds have filled, unless a recent scan survived the restart
  const age = isa.generated ? Date.now() - Date.parse(isa.generated) : Infinity;
  // the world-news feed can take a few minutes to fill after a restart: keep retrying every minute until it has
  const startup = async (tries = 0) => { if ((await runEvents("startup")) === "not-ready" && tries < 20) setTimeout(() => startup(tries + 1), 60_000); };
  setTimeout(startup, age < minutes * 60_000 ? (minutes * 60_000 - age) : 60_000);
  setInterval(() => runEvents("scheduled"), minutes * 60_000);
  // A critical chokepoint alert can change the picture: rescan, at most every 30 minutes
  let last = 0;
  bus.on("alert", (a) => {
    if (a.severity !== "critical" || Date.now() - last < 30 * 60_000) return;
    last = Date.now(); setTimeout(() => runEvents(`critical alert: ${a.title}`), 60_000);
  });
}
