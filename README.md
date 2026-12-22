# HCL-Tech-Hackathon
Letsss Goooo !!!

Shows which products will run out in the next 7 days, where, and what a planner can do about it.

## The problem we chose

Planners find out about shortages too late, and the facts they need are spread over stock records, supplier orders and company documents. We answer one question well:

> Which product is most at risk next week, what do the latest supplier communications tell us, and what practical options should we consider before the customer deadline?

**Our answer for 28 September 2026:**

- **P108 is most at risk.** It has no stock in any warehouse and could be about 867 units short by 5 October. No warehouse has any to move, so escalate today and ask suppliers for dates.
- **P101 has the customer deadline.** Every warehouse lasts to 4 October, but the customer order comes on top. We can safely promise 440 to 757 units, depending on the warehouse.

## Run it

You need Python 3.11+, Node 24 and `make`. The workbook is not in Git, so copy it to `data/supply_chain_dataset.xlsx` first.

```bash
make setup
make start
```

Then open http://localhost:8000. Only `make setup` needs the internet.

| Command | What it does |
|---|---|
| `make start` | Loads the data, builds the app and starts it. Add `PORT=8001` if port 8000 is busy |
| `make test` | Runs all tests. They never touch the demo data |
| `make reset` | Puts the demo data back to its starting state |

We have run this on macOS only.

## Settings

Copy `.env.example` to `.env` to change these, or add one to the command, such as `make start PROMISE_KEEPS_DAYS=10`.

| Setting | Usual | Meaning |
|---|---|---|
| `PROMISE_KEEPS_DAYS` | 7 | Days of its own forecast a warehouse keeps before we promise its stock to a priority order |
| `TRANSFER_KEEPS_DAYS` | 14 | Days it keeps before it sends stock to another warehouse |

A warehouse always keeps enough to last to the due date, even if the first setting is lower.

## How well it works

| Check | Result |
|---|---|
| Forecast error, six past weeks | 11.6%. Two machine learning models: 12.1% and 12.2%. Same day last week: 14.8% |
| Likely range, meant to hold 80% of results | Held 78% |
| Usual weekly delivery came on the expected day | 175 of 180 checks |
| Read a new question correctly | 21 of 24. It declined the other 3 |
| Found the right document in its top three | 21 of 22 |

**What does not work:** no method saw the jump in P101 orders coming. Our error that week was 38%, so for P101 we show three cases instead of one number.

## What we assumed

- Today is 28 September 2026, the last day in the data.
- The P101 customer order is due by 4 October, and comes on top of the orders we forecast.
- Each warehouse keeps 7 days of its own forecast before we promise its stock, and 14 days before it sends any out.
- Orders we could not fill are lost, not added to later days.
- Stock lasting under 2 days is Critical, under 7 is High and under 14 is Watch.

## Limits

- The P101 order's quantity and warehouse are not in the data, so the planner enters them.
- Only 7 days of data follow the P101 jump. The three cases are assumptions that we could not test.
- We chose the forecast method on the same six weeks we report, so errors on new weeks may be a little higher.
- WH-NORTH may not have all its P101 stock: 814 units came in without matching deliveries. Someone should count them.
- The app reads two kinds of question. We wrote the test questions ourselves.
- Supplier offers and delays from the documents are entered in `backend/app/config.py`. A new notice would need a new entry there.
- There is no login or live data. The app only advises, and a person decides.

## What we would improve next

1. Test the P101 cases as new weeks of data arrive.
2. Read delays and offers from supplier notices automatically, with a person checking each one.
3. Connect to live stock, and learn why receipts and deliveries do not match.
4. Add AI wording for the answers, without letting it change numbers or sources.

## Read more

- [HLD.md](HLD.md): the whole system in one picture, with talking points
- [docs/DEMO.md](docs/DEMO.md): demo script and likely questions
- [ARCHITECTURE.md](ARCHITECTURE.md): how it works, in plain words
- [docs/API.md](docs/API.md): the addresses the screens use
- [DESIGN.md](DESIGN.md): screens and demo flow
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) and [HANDOFF.md](HANDOFF.md): full plan and current progress
