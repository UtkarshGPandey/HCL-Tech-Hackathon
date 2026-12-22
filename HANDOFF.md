# Handoff

## Status
Phase 1 (Discovery & Plan). Plan and architecture written. Waiting for the user's go-ahead to code. No application code, so there is no build to run.

## Done & Verified
- Read the full challenge brief and all three workbook sheets.
- Profiled data quality and ran a preliminary forecast backtest using temporary scripts outside the repo.
- Wrote `IMPLEMENTATION_PLAN.md` on branch `feat/supply-intelligence` (from `d7db561`).
- Wrote `ARCHITECTURE.md`, the beginner-friendly explanation for the ideation round. It also serves as the HLD.
- Wrote `DESIGN.md`: stock runway, demo flow, colours, font and UI rules. Contrast and equal-width digits were checked.

## Remaining
- [ ] User gives the go-ahead to code
- [ ] Stages 1-6 in `IMPLEMENTATION_PLAN.md`, section 6. One stage at a time; stop for review after each

## Exact Next Step
After the go-ahead: copy the two supplied files unmodified into `data/` (keep them out of Git), then build stage 1 (tasks 1-2) only.

## Architecture & Decisions
- React + Tailwind, FastAPI, SQLite, no Docker (user decision, replaces the procedure default). Ports and env vars are not set yet.
- Consult the user before any decision that affects the idea.
- Planning date is 2026-09-28. Forecast `Customer_Orders`, not `Units_Sold`.
- P108 has the largest projected 7-day gap; P101 is the named customer commitment. Report both (user decision).
- Ledger closing stock is the stock position, because POs and ledger receipts do not reconcile.
- Smoothing x weekday is the default forecast; ML models did not beat it overall.
- No login in the core build; LLM rewording is optional, added last and off by default (user decision).
- Skills: the eight original project skills, plus `frontend-design` from `anthropics/skills` (commit `c82f95b`, Apache 2.0). Follow it and `DESIGN.md` for all UI work. Other optional skills in the procedure are not installed.

## Run & Test Commands
None yet.

## Blockers / Failed Attempts
- Organiser questions are in plan section 10.
