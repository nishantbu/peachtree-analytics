# Peachtree Analytics

Four dashboards from my work as Business and Revenue Analyst at Peachtree Entertainment
(2025–26), rebuilt in Python and JavaScript. Live at
<https://nishantbu.github.io/peachtree-analytics/>.

| Dashboard | What it shows |
|---|---|
| [Peachtree Intelligence](https://nishantbu.github.io/peachtree-analytics/pit/) | Company reporting tool: ticket pace, break-even risk, weekly revenue, settlement |
| [Pricing and demand](https://nishantbu.github.io/peachtree-analytics/pricing/) | Which price tier drove a sales decline; live what-if price model |
| [Festival post-event report](https://nishantbu.github.io/peachtree-analytics/festival-report/) | Ticketing, gate scans, food and beverage, lineup audience |
| [Artist tour dashboard](https://nishantbu.github.io/peachtree-analytics/tour/) | Per-date sales, sell-through and pacing for one tour |

**Data.** Everything here is synthetic: figures are rescaled and resampled, and artist and
venue names are fictional (festival brands kept). No person-level or payment fields are
included. The originals ran in R/Shiny on PostgreSQL.

## How it works

```
data/raw/*.csv  ->  pipeline/ (pandas)  ->  site/<dashboard>/data.json  ->  site/ (HTML + JS)
```

- `pipeline/pit.py` holds the business rules worth reading: comps inside or outside the
  ticket count, break-even status that never turns an unknown into a number, show health
  from sales pace against the dollars still needed, and weekly revenue that counts every
  show ever tracked rather than only today's roster.
- `pipeline/checks.py` asserts invariants on the built data; a failure stops the deploy.
- GitHub Actions runs the tests, rebuilds weekly so dates stay current, and deploys to Pages.

## Run locally

```
pip install -r requirements.txt
python -m pytest -q
node --test "site/**/*.test.mjs"
python -m pipeline.build
python -m http.server -d site 8000
```
