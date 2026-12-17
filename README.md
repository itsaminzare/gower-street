<p align="center">
  <a href="https://gower-street-terminal-sg.onrender.com"><img src="docs/logo.png" alt="gowerstreet" width="520"></a>
</p>

<h1 align="center">Gower Street</h1>

<p align="center"><b>What today's world news means for your ISA, in pounds.</b></p>

<p align="center">
  <a href="https://gower-street-terminal-sg.onrender.com"><b>Website</b></a> ·
  <a href="https://gower-street-terminal-sg.onrender.com/isa"><b>Check my ISA</b></a> ·
  <a href="https://gower-street-terminal-sg.onrender.com/#how"><b>How it works</b></a><br>
  <i>Free hosting, so the first load after a quiet spell can take up to a minute.</i>
</p>

<p align="center">
  <a href="https://gower-street-terminal-sg.onrender.com"><img src="docs/site-hero.jpg" alt="The Gower Street website" width="900"></a>
</p>

Gower Street is for UK investors with a Stocks and Shares ISA. Every hour, Claude reads credited world news (wars, tariffs, sanctions, central banks, elections, energy) and live shipping alerts, and picks the events that could move UK portfolios. For each one it judges how far world shares, oil, gold, the pound and gilts would move if things get worse. Code then turns that into pounds for each of the visitor's own holdings.

- **Your ISA, in pounds.** Pick from 50 popular UK funds, trusts and shares and type roughly what each is worth. Each event card shows what it could do to your ISA, and which holdings drive it.
- **Measured, not guessed.** Each holding's sensitivity to the five markets comes from five years of weekly prices (`scripts/isa-betas.mjs` writes `public-data/isa-betas.json`). Weak fits lean towards their sector's typical behaviour.
- **Private.** No account and no broker login: holdings are kept only in the visitor's browser.
- **Information, not advice.** It never says buy or sell. Every event lists its sources, and unverified reports are labelled.

<p align="center">
  <img src="docs/isa-event.png" alt="A My ISA event card: Iran war escalates with tanker attacks in Hormuz, and what it could do to an example £20,000 ISA" width="900">
</p>

Built by **Mohammadamin Zare** at University College London. It started with one question: when a tanker is hit in the Persian Gulf, what does it actually mean? The terminal below answered it for oil traders; My ISA answers it for ordinary UK savers.

---

# The engine underneath: the terminal

The terminal still runs at `/app`, though the website no longer links to it. It tracks every tanker through the **Strait of Hormuz**, **Bab el-Mandeb**, the **Suez Canal** and the **Cape of Good Hope**, flags incidents the moment they happen, and feeds those shipping alerts into the ISA event scan. It also has an AI trade desk whose every proposal is computed, risk-checked and audited in code, and approved by a human. It was first built for the Agentverse 2026 Finance Track; everything below documents it.

## Demo

<p align="center">
  <a href="docs/gower-street-promo.mp4">
    <img src="docs/promo.webp" alt="Gower Street Terminal tour" width="900">
  </a><br>
  <b><a href="docs/gower-street-promo.mp4">▶ Watch in full HD</a></b>
</p>

### The film

<p align="center">
  <a href="docs/gower-street-film.mp4">
    <img src="docs/film.webp" alt="Gower Street: the 30-second film" width="380">
  </a><br>
  <b><a href="docs/gower-street-film.mp4">▶ Watch the film (30 s)</a></b>
</p>

A 30-second motion-graphics film on the site's moving green glow: why oil chokepoints matter, what Gower Street does, and the evidence behind it. It is drawn frame by frame from [`scripts/media/film/film.html`](scripts/media/film/film.html) and rendered with [`render-film.mjs`](scripts/media/film/render-film.mjs).

## The app

The terminal is the **app** at `/app`, which has a sidebar of pages:

| | |
|---|---|
| <img src="public/img/app-overview.png" alt="Overview page"><br>**Overview**: prices, a risk card for each chokepoint, Claude's brief, alerts and news | <img src="public/img/app-ships.png" alt="Live ships page"><br>**Live ships**: AIS positions on a nautical chart, shipping lanes outlined |
| <img src="public/img/app-alerts.png" alt="Alerts page"><br>**Alerts**: every incident, beside the maps so it can be located | <img src="public/img/app-desk.png" alt="AI trade desk page"><br>**AI trade desk**: proposals, risk checks and the human decision |

Also: **Markets** (prices, futures curve, chokepoint flows, disruption scenario), **News & statements** (credited news, official statements from every side, social posts) and **Research** (the event study and a day-by-day replay of the 2023–24 Red Sea crisis). On a phone, the sidebar opens from a menu button.

## User manual

<a href="docs/Gower-Street-Terminal-Manual.pdf"><img src="docs/manual-cover.png" alt="Getting started on Gower Street Terminal" width="200" align="right"></a>

**[Getting started on Gower Street Terminal](docs/Gower-Street-Terminal-Manual.pdf)** (PDF, 16 pages) walks through every page of the app: the chokepoint risk cards, ship maps, incident alerts, the AI trade desk and its risk limits, the AI analyst, markets, news and official statements, the research, using it on a phone, a quick reference and the evidence.

It can also be downloaded inside the terminal from **User manual** at the bottom of the sidebar.

<br clear="right">

---

## What it does

| | |
|---|---|
| **Ships** | Live AIS positions in four chokepoints, with tankers highlighted, 24-hour replay, transit counts, and VesselFinder's map ("More ships") for areas the free feed cannot see |
| **Incidents** | Automatic alerts for distress signals, sudden stops in the lane, ships going dark, GPS jamming, OFAC-sanctioned vessels and suspected ship-to-ship transfers |
| **Information** | Credited news from named outlets; official statements from the US, Iran, Israel, the Houthis, the Persian Gulf states, the UK and the UN, each labelled by side; social posts marked unverified |
| **Markets** | Brent, WTI, products, gas, gold and tanker equities; futures curve and spreads; IMF PortWatch transit data; a disruption scenario calculator |
| **AI analyst** | A sourced risk brief every hour and after critical alerts, plus a chat that answers from the live data |
| **Trade desk** | An agent proposes paper trades; code prices them, checks them against hard limits and logs every step; a human approves or rejects |

## The trade desk

The model contributes judgement only: direction, probability, horizon and the evidence behind it. Everything else is deterministic:

- **Base rates** are looked up from an event study of 20 Persian Gulf and Red Sea incidents since 2019, not written by the model.
- **Levels, costs and expected value** are computed in code, and the formula is shown for every trade.
- **Risk limits** are enforced in code: at most 1% of book per trade and 3% in total, one position per instrument, positive expected value after costs, and a cap on how far the model's confidence may exceed history.
- **Human approval** is required for every trade. A kill switch halts or flattens the book, and every action by the agent, the server or a person is written to an audit log.
- **Decision traces** link each trade back to the exact data the agent saw.

Paper trading only: no code path can place an order.

### Risk controls and data

| | |
|---|---|
| **The agent may do alone** | Read the live data, write the brief, answer questions, and *propose* paper trades. |
| **Code enforces, whatever the agent says** | Prices, costs, expected value and every risk limit: 1% of book per trade, 3% open, 2% per risk group, one position per instrument, positive EV after costs, confidence capped at 25 points over the historical base rate, stops outside normal noise. A trade that fails any check is blocked. |
| **Needs a human** | Opening every trade (Approve / Reject), closing it, and the kill switch (halt, or halt and flatten). Unapproved proposals lapse after 60 minutes, and approval is refused if the price has drifted. Every action by the agent, the server or a person is in the audit log, and each trade links to the exact inputs the agent saw. |
| **Where each model runs** | Anthropic Claude (Haiku 5.5 on the public site; set by `ANALYST_MODEL`) runs in Anthropic's cloud, called through the Claude API from the terminal's server (Render, Singapore). No model runs in the visitor's browser. |
| **What user data leaves the device** | No accounts, no cookies, no personal data collected. Questions typed into Ask go to the server and on to the Claude API to be answered. The server sees visitors' IP addresses only to apply rate limits, and records approvals under a short one-way hash of the IP, never the address itself. Display preferences stay in the browser's local storage. |

Benchmarks are declared up front: cash, buy-and-hold over the same window, and a naive "buy the headline" rule, all after the same trading costs.

## Evidence

All results are after trading costs and measured out of sample, where each call may only use earlier incidents. Samples are small and the figures are stated as such.

| Test | Result |
|---|---|
| Next-day Brent direction after an incident | 5 of 14 correct (p = 0.91): no edge |
| Fading escalation over 20 trading days | 9 of 14 correct; +1.3% per incident against −2.6% for buy-and-hold (90% CI of the edge: +0.5% to +7.5%) |
| The AI desk itself (Claude Haiku), given only what was known each day | Traded 4 of the 20 incidents, 1 trade profitable, −0.67% of book in total (90% CI per incident −0.09% to +0.02%): a small loss and no evidence of skill. The risk checks blocked 4 further ideas |

The last result is why the desk is built around human approval and hard limits rather than autonomy: the model adds judgement, not a proven edge. The **Research** window in the app shows the full study, and **Red Sea 2024** replays the 2023–24 crisis day by day.

Reproduce with `node scripts/build-research.mjs` and `node scripts/agent-backtest.mjs`.

### Sealed hidden test (Agentverse finance kit)

The kit's `real-markets` challenge supplies prices only, with no news, so it cannot exercise the news-driven agent. It does test the desk's deterministic risk layer, packaged as a long-only, price-only strategy in [`src/strategy.js`](src/strategy.js): volatility-scaled trailing stops, entry only when the expected move clears costs, exit when the trend breaks. The kit generated 60 windows of real Binance Vision prices in memory after the code was fixed, committed to its seed before the run and revealed it afterwards. Orders fill at the next bar, with fees and slippage.

| Result (60 hidden real-price paths) | |
|---|---|
| Wins / losses against buy-and-hold | 32 / 28 (sign test p = 0.70) |
| Median excess over buy-and-hold | +0.56% of capital |
| Beat holding cash | 17 of 60 |
| Mean maximum drawdown | 6.5% |
| Verdict | Not distinguishable from buy-and-hold |

Full report, seed commitment and reveal: [`evidence/agentverse-challenge-real-markets-60`](evidence/agentverse-challenge-real-markets-60/REPORT.md). The adapter's SHA-256 recorded by the kit (`5f08ea2c…bdc07`) matches [`scripts/agentverse-adapter.mjs`](scripts/agentverse-adapter.mjs). To rerun, with the kit's `finance` folder:

```bash
python bench.py challenge --pack real-markets --cases 60 --project <repo> --output <new-dir> --adapter node <repo>/scripts/agentverse-adapter.mjs
```

## Running it

Requires Node.js 22 or later.

```bash
npm install
```

```bash
npm start
```

Open http://localhost:8787 for the website, http://localhost:8787/isa for My ISA and http://localhost:8787/app for the terminal. `npm run demo` runs with clearly labelled simulated ships instead of live AIS.

Copy `.env.example` to `.env` to add keys. All are optional; any panel without its key says so instead of showing invented data.

| Key | Enables |
|---|---|
| `AISSTREAM_API_KEY` | Live ship positions (free at aisstream.io) |
| `ANTHROPIC_API_KEY` | AI analyst, chat and trade desk (Anthropic Claude; `ANALYST_MODEL` picks the model) |
| `NTFY_TOPIC` or `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` | Phone alerts |
| `X_BEARER_TOKEN`, `BSKY_HANDLE` / `BSKY_APP_PASSWORD`, `TELEGRAM_CHANNELS` | Social sources |

`render.yaml` deploys it to Render's free plan; a `Dockerfile` is included for other hosts.

**Manual and videos.** The user manual's source is [`docs/manual/manual.html`](docs/manual/manual.html). [`scripts/media/`](scripts/media) rebuilds the PDF (`build-manual.mjs`) and the promo videos from the live site (`record-tour.mjs`, `promo-cards.mjs`, `assemble-promo.mjs`). These need `playwright-core`, Google Chrome and ffmpeg, which the app itself does not use.

## Data sources

Yahoo Finance and CNBC (delayed prices) · Binance Vision (CC BY-NC-SA 4.0; real-price windows in the kit's hidden test, not endorsed by Binance) · IMF PortWatch (chokepoint transits) · aisstream.io (AIS) · US Treasury OFAC SDN list (sanctions) · named news outlets, Google News and Reddit (headlines, credited) · VesselFinder (More ships map) · OpenFreeMap, OpenMapTiles and OpenStreetMap (map) · Anthropic Claude (analysis). Each is used under its provider's terms; see [NOTICE.md](NOTICE.md).

## Limitations

- Free AIS relies on shore receivers and has little coverage inside the straits; ships also go dark or spoof positions deliberately.
- Prices are delayed. Detections are heuristics to investigate, not confirmed events.
- The historical samples are small, and the model may know how past events ended, so the live paper record is the only fully unseen test.
- Nothing here is investment advice.

## Credits

- **Anthropic Claude** (via the Claude API) powers the live AI analyst, chat and trade-desk proposals, and the agent backtest.

## Licence

© 2026 Mohammadamin Zare, University College London. All rights reserved. See [LICENSE](LICENSE).
