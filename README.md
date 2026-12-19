# FORVEX — Real Estate Intelligence Demo

A local-first, reproducible demonstration of Firecrawl-powered property research for independent brokers and small agencies in Brazil. The first markets are Águas Lindas de Goiás and Brasília.

This standalone project is a small, source-visible prototype, not the private FORVEX system, a live brokerage feed, or a property valuation service.

## Quick start — no API key, no paid services

Requires Node.js 22 or newer. No npm dependencies or install step.

```bash
npm test
npm start
```

Open http://127.0.0.1:3000. Explore six distinctly labeled fictional listings, filter by market or property type, inspect the price coverage and median, and export the filtered rows as CSV. Prices in sample mode are illustrative only.

## Optional live research

Live calls are disabled by default. They can consume Firecrawl credits and are not required to evaluate the demo.

1. Copy `.env.example` to `.env`.
2. Set `ENABLE_LIVE=true`, a valid `FIRECRAWL_API_KEY`, and `FIRECRAWL_ALLOWED_DOMAINS` to domains whose permission and terms you have checked.
3. Start the application, select a specific city and permitted source, and explicitly confirm the request in the dashboard.

Never commit your real `.env` or API key. The key stays server-side, and the server listens on loopback only. The interface limits each live run to one search and up to five distinct permitted URLs, with a 10-second cooldown. Firecrawl may charge separate credits for search and scrape. Review your account limits before enabling live mode.

The workflow:

- **Search:** POST to [Firecrawl v2 Search](https://docs.firecrawl.dev/features/search) using a domain-scoped Portuguese property query.
- **Validate:** normalize links, remove common tracking parameters, reject non-HTTP(S) URLs and URLs outside the configured domain.
- **Scrape:** POST to [Firecrawl v2 Scrape](https://docs.firecrawl.dev/features/scrape) for Markdown from approved source URLs. Reject returned sources outside the selected domain.
- **Extract:** use explicit BRL and area patterns; conflicting values are left blank. The type is a title heuristic; city is a text signal.
- **Review:** keep the source link, classify all live results as **unverified candidates**, and export selectively. No contact details or full Markdown are stored.

A discovery result is not necessarily an individual or active listing. Prices can be misleading, and source pages must be checked manually. The app uses deterministic extraction rather than an LLM; an AI enrichment stage is a future extension, not a claimed shipped feature.

## Reproduce the workflow in n8n

Use a Manual Trigger and a server-side HTTP Request node:
- POST `https://api.firecrawl.dev/v2/search` with bearer authentication, JSON query such as `site:YOUR_PERMITTED_DOMAIN imóvel à venda Brasília`, and limit 5.
- Split the returned `data.web` (or array-shaped `data`); validate each origin against explicit permitted domains and deduplicate the URLs before continuing.
- POST `https://api.firecrawl.dev/v2/scrape` with each approved URL and `formats: ["markdown"]`.
- Apply the candidate extraction patterns from `intelligence.mjs`; preserve source links and manually verify each result.

This is a reproducible guide, not an imported or deployed n8n workflow. Store credentials in n8n's credentials manager rather than in node parameters.

## Tests and boundaries

`npm test` runs unit and HTTP integration tests using Node's built-in test runner and simulated Firecrawl responses. Tests use no API key or credits. The actual remote API has not been invoked as part of this release.

The demo uses no customer data, no contact harvesting, no bulk messages, no private FORVEX code, and no autonomous purchases. Respect permitted sources, website rules, and applicable privacy requirements. Never treat this application as a formal appraisal, legal or investment decision tool.

## Project structure

- `server.mjs` — local HTTP service and live-mode controls
- `intelligence.mjs` — Firecrawl adapter, normalization, extraction and summaries
- `public/` — responsive dashboard
- `test/` — automated tests
- `.env.example` — shareable configuration template

The repository is public for evaluation. No general redistribution license has been selected for this demonstration; the private FORVEX project is not included.
