# Handoff

## Status
Stages 1 and 2 of 6 are built and working. Waiting for the user to review stage 2 before stage 3.

## Done & Verified
- Read the full challenge brief and all three workbook sheets.
- Profiled data quality and ran a preliminary forecast backtest using temporary scripts outside the repo.
- Wrote `IMPLEMENTATION_PLAN.md` on branch `feat/supply-intelligence` (from `d7db561`).
- Wrote `ARCHITECTURE.md`, the beginner-friendly explanation for the ideation round. It also serves as the HLD.
- Wrote `DESIGN.md`: stock runway, demo flow, colours, font and UI rules. Contrast and equal-width digits were checked.
- **Stage 1 (tasks 1-2):**
  - `backend/app/`: `ingest.py` reads and validates, `checks.py` finds data problems, `risk.py` calculates shortages, `pipeline.py` runs it all, `api.py` serves it.
  - `frontend/src/`: `RiskOverview.tsx` and `DataProblems.tsx`.
  - Endpoints: `/api/health`, `/api/risks`, `/api/data-issues`.
- **Stage 2 (task 3):**
  - `backend/app/forecast.py`: smoothing x weekday, jump rule, P101 cases. `backtest.py`: five methods on six past weeks, plus ranges.
  - Endpoints: `/api/forecasts/{product}`, `/api/evaluation`.
  - `frontend/src/`: `ProductPage.tsx`, `OrdersChart.tsx`, `EvidencePage.tsx`, `router.tsx`. Data problems moved to the Evidence page.
  - Result: 11.6% error, against 12.1% and 12.2% for ML. `test_real_data.py` fails if these change, so the docs stay right.
- 61 backend and 11 frontend tests pass. Checked in a browser at 1280 x 720 and phone width.

## Remaining
- [ ] User reviews stage 2
- [ ] Stage 3: day-by-day risk with three supply cases, shown on the stock runway (task 4)
- [ ] Stages 4-6 in `IMPLEMENTATION_PLAN.md`, section 6. One stage at a time; stop for review after each

## Exact Next Step
After the user approves stage 2: ask them to confirm the Critical, High and Watch limits, then build stage 3 only. Extend `backend/app/risk.py` with dated arrivals and add the runway to `RiskOverview.tsx`.

## Architecture & Decisions
- React + Tailwind, FastAPI, SQLite, no Docker (user decision, replaces the procedure default). App runs on port 8000; live reload uses 5173. Optional env vars are in `.env.example`.
- Consult the user before any decision that affects the idea.
- Planning date is 2026-09-28. Forecast `Customer_Orders`, not `Units_Sold`.
- P108 has the largest projected 7-day gap; P101 is the named customer commitment. Report both (user decision).
- Ledger closing stock is the stock position, because POs and ledger receipts do not reconcile.
- Smoothing x weekday is the forecast; ML models did not beat it overall.
- P101 cases (user decision): fades = normal in 7 days, holds = last week's level, grows = another 40%. For a product that jumped, fades and grows are its range.
- P108 (867) and P109 (838) are close. Stage 3 separates them, because P109 has open orders due this week and P108 has none.
- No login in the core build; LLM rewording is optional, added last and off by default (user decision).
- Skills: the eight original project skills, plus `frontend-design` from `anthropics/skills` (commit `c82f95b`, Apache 2.0). Follow it and `DESIGN.md` for all UI work. Other optional skills in the procedure are not installed.

- The app stores one set of results. Each `make data` replaces it in one step; a failed load keeps the old results.
- A row is short in 7 days exactly when its level is Critical or High. Level limits are in `config.py` and still need the user's decision in stage 3.
- `data/` is ignored by Git. Each person copies the workbook to `data/supply_chain_dataset.xlsx`.

## Run & Test Commands
```bash
make setup   # once
make start   # load data, build, open http://localhost:8000
make test    # all tests
make reset   # reload the demo data
```

## Blockers / Failed Attempts
- FastAPI can open and use a SQLite connection in different threads, which caused 500 errors in the browser. Fixed in `db.py`, with a test.
- The Claude app's preview launcher cannot read `~/Documents` on this Mac. Start the server with `make start` instead.
- Test runs print a harmless `httpx` deprecation warning.
- Organiser questions are in plan section 10.
