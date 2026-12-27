<p align="center">
  <a href="https://gowerstreet.co.uk"><img src="docs/logo.png" alt="gowerstreet" width="520"></a>
</p>

<h1 align="center">Gower Street</h1>

<p align="center"><b>What today's world news means for your ISA, in pounds.</b></p>

<p align="center">
  <a href="https://gowerstreet.co.uk"><b>Website</b></a> ·
  <a href="https://gowerstreet.co.uk/isa"><b>Check my ISA</b></a> ·
  <a href="https://gowerstreet.co.uk/#how"><b>How it works</b></a><br>
  <i>Free hosting, so the first load after a quiet spell can take up to a minute.</i>
</p>

<p align="center">
  <a href="https://gowerstreet.co.uk"><img src="docs/site-hero.jpg" alt="The Gower Street website" width="900"></a>
</p>

Gower Street is for UK investors with a Stocks and Shares ISA. Every day, and every few hours while people are using the site, Claude reads credited world news (wars, tariffs, sanctions, central banks, elections, energy) and live shipping alerts, and picks the events that could move UK portfolios. For each one it judges how far world shares, oil, gold, the pound and gilts would move if things get worse. Code then turns that into pounds for each of the visitor's own holdings.

- **Your ISA, in pounds.** Pick from 50 popular UK funds, trusts and shares and type roughly what each is worth. Each event card shows what it could do to your ISA, and which holdings drive it.
- **Measured, not guessed.** Each holding's sensitivity to the five markets comes from five years of weekly prices (`scripts/isa-betas.mjs` writes `public-data/isa-betas.json`). Weak fits lean towards their sector's typical behaviour.
- **Private.** No account and no broker login: holdings are kept only in the visitor's browser.
- **Information, not advice.** It never says buy or sell. Every event lists its sources, and unverified reports are labelled.

<p align="center">
  <img src="docs/isa-event.png" alt="A My ISA event card: Iran war escalates with tanker attacks in Hormuz, and what it could do to an example £20,000 ISA" width="900">
</p>

Built by **Mohammadamin Zare** at University College London. It started with one question: when a tanker is hit in the Persian Gulf, what does it actually mean for ordinary savers?

## How the numbers are worked out

1. **The events.** Every day, and every few hours while people are using the site, Claude reads credited headlines from named outlets, official statements and live shipping alerts, and returns up to six events that could move UK portfolios. For each it gives a plain-English summary, its sources, whether it is verified, and a scenario: how far world shares, oil, gold, the pound and UK gilts would move if it gets worse over about two weeks, plus any sector-specific effects.
2. **Your holdings.** Each of the 50 funds, trusts and shares has measured sensitivities to those five markets, from a regression on five years of weekly prices. Holdings with a weak fit are pulled towards their sector's typical behaviour.
3. **The pounds.** In your browser, each holding's move is its sensitivities times the scenario, plus any sector effect, times what you hold. The card shows the total and the holdings that drive it.

Claude only judges the scenario; code clamps it to sensible limits and does every calculation. Nothing is a forecast, and nothing tells you to buy or sell.

## Running it

Requires Node.js 22 or later.

```bash
npm install
npm start
```

Open http://localhost:8787 for the website and http://localhost:8787/isa for My ISA.

Copy `.env.example` to `.env` to add keys. Without them the site still runs, and says so instead of showing invented data.

| Key | Enables |
|---|---|
| `ANTHROPIC_API_KEY` | The world-event scan (Anthropic Claude; `ANALYST_MODEL` picks the model) |
| `AISSTREAM_API_KEY` | Live shipping alerts fed into the scan (free at aisstream.io) |
| `AI_IDLE_HOURS`, `AI_BUSY_HOURS`, `ISA_EVENTS_DAILY_MAX` | How often the AI runs: every 24 hours with nobody on the site, every 3 hours while someone is; at most 30 scans a day |

To refresh the holdings' sensitivities from the latest prices, run `node scripts/isa-betas.mjs`; it writes `public-data/isa-betas.json`.

`render.yaml` deploys it to Render's free plan; a `Dockerfile` is included for other hosts.

## Data sources

Yahoo Finance (weekly prices for the sensitivities) · named news outlets and Google News (headlines, credited) · official government and agency statements · aisstream.io and IMF PortWatch (shipping) · US Treasury OFAC SDN list (sanctions) · Anthropic Claude (event analysis). Each is used under its provider's terms; see [NOTICE.md](NOTICE.md).

## Limitations

- Sensitivities come from the past five years; a holding can behave differently in a new kind of crisis.
- Scenarios are judgements about what could happen if an event gets worse, not forecasts, and news reports can be wrong or unverified.
- It covers 50 popular UK holdings, not every fund or share.
- Nothing here is financial advice.

## Credits

- **Anthropic Claude** (via the Claude API) reads the news and judges each event's scenario.

## Licence

© 2026 Mohammadamin Zare, University College London. All rights reserved. See [LICENSE](LICENSE).
