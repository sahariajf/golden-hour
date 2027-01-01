# Golden Hour

**One AI service, shared by five banks, that follows stolen money and freezes it before it becomes cash.**

Made for Mission 02 of the Byte City AI Hackathon, RUET CSE Fest 2K27.

When a customer writes "my money is gone", in Bangla, Banglish or English, Golden Hour understands the message, follows the money through all banks, decides which accounts are involved, freezes the stolen amount by the rule of the bank that holds it, and explains everything to the caller and the bank. Nobody has to click anything.

| | |
|---|---|
| Website | https://golden-hour.167.71.192.92.sslip.io |
| Event API | `https://golden-hour.167.71.192.92.sslip.io/events` |
| How it works, with diagrams | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Why we built it this way, and its limits | [docs/DECISIONS.md](docs/DECISIONS.md) |

## The idea

> **AI reads and judges. Code finds the facts, checks the rules and acts.**

```mermaid
flowchart LR
  City["Byte City<br/>customers and banks"] -- events --> In["Event API<br/>saves, answers 200"]
  In --> DB[("PostgreSQL<br/>events, jobs, cases,<br/>steps, costs")]
  DB --> W["Worker<br/>many cases side by side"]
  W -- facts --> AI["Claude<br/>reads and judges"]
  AI -- opinion --> W
  W --> Check["Code checks<br/>rule, evidence, amount, owner"]
  Check -- freeze, ask, release --> City
  DB --> Portal["Portal API<br/>who may see what"] --> Web["Website<br/>admin and banks"]
```

A message can influence an opinion, but it can't give an order: nothing is frozen or released before code has checked it.

## Measured

| What | Result |
|---|---|
| From a victim's message to our first freeze request, on the live server at 9 seconds per city minute | 8.7 s on average, 11.6 s at most (5 cases) |
| AI cost of one case | $0.04 on average, $0.11 at most (72 practice cases) |
| AI cost of one answered question | about $0.02 |
| Reading all 97 bank documents, once | about $1.70 |

These come from our own practice runs with the Test Runner, not from the judges' problems.

## Run it on your computer

You need Node.js 24, Docker and a Claude API key.

**1. The city.** Start the Test Runner, open http://localhost:12027 and register a team with the event address `http://host.docker.internal:9000/events`:

```bash
docker run --rm -p 127.0.0.1:12027:12027 --add-host=host.docker.internal:host-gateway naim145/byte-city-test-runner
```

**2. The database:**

```bash
docker run -d --name golden-hour-db -p 127.0.0.1:5433:5432 \
  -e POSTGRES_USER=golden -e POSTGRES_PASSWORD=golden -e POSTGRES_DB=golden postgres:17-alpine
```

**3. The backend:**

```bash
cd backend
npm install
cp .env.example .env    # fill in CITY_KEY, ANTHROPIC_API_KEY, ADMIN_EMAIL and ADMIN_PASSWORD
npm run dev             # http://localhost:9000
```

At the first start it creates the tables, and the AI reads the bank documents. That takes about a minute and happens only once.

**4. The website:**

```bash
cd frontend
npm install
npm run dev             # http://localhost:3000
```

Press Start in the Test Runner, and watch the cases appear. As the admin, "Live run" shows each message with a stopwatch: live, or played again from our records.

### Settings of the backend

| Name | Meaning |
|---|---|
| `CITY_URL`, `CITY_KEY` | Test Runner or Evaluator. Only these two change between them |
| `EVENTS_URL` | Our own event API, as the Test Runner reaches it. Lets the admin start practice runs on the "Live run" page. Leave it out on the Evaluator |
| `DATABASE_URL` | PostgreSQL |
| `ANTHROPIC_API_KEY` | Claude |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first admin of the website |
| `PORT` | 9000 if you don't set it |

### Commands

| In `backend/` | |
|---|---|
| `npm test` | Tests for tracing, rules, account facts and private logs. With `TEST_DATABASE_URL` also for sign-in and privacy between banks |
| `npm run typecheck` | Type errors |
| `npm run rules` | Shows each bank's rules in force, as the AI read them |

| In `frontend/` | |
|---|---|
| `npm run lint`, `npm run build` | Checks and builds the website |

## Deployment

Each push to `main` runs all checks. If they pass, GitHub builds the images and the server starts them. If the new version doesn't answer, the server goes back to the one before.

On the server, in the folder with `compose.yml`:

| To do | Command |
|---|---|
| Stop the backend | `docker compose stop backend` |
| Start it again | `docker compose start backend` |
| Restart it | `docker compose restart backend` |
| Read its log | `docker compose logs -f backend` |

After a restart it reads the events it missed and continues. To switch to the Evaluator, change `CITY_URL` and `CITY_KEY` in `.env` and run `docker compose up -d backend`. First set-up: copy `deploy/` to the server and fill in `deploy/.env.example`.

## The website

| Admin (our company) | Bank officers |
|---|---|
| Approves officers, suspends and restores banks | Sign up, wait for approval, sign in |
| Sees all cases, activity and what failed | See cases and freezes that involve their bank |
| Sees the AI cost, in total and for each case | Follow a case step by step: reason, document, evidence, doubts |
| | Write notices, which the AI uses in its next answer |

The server decides who sees what, not the page: [the exact rules](docs/ARCHITECTURE.md#6-who-sees-what).

## Optional tasks, and how to check them

| Task | How to check |
|---|---|
| **Linked cases** | When stolen money of two victims went through the same account, both cases show each other under "Linked cases" |
| **Money map** | Open a theft case: "Where the money went" draws the path, bank by bank, with what is frozen and what became cash |
| **Officer corrections** | As an officer, mark a decision as wrong and say why. In a later, similar case, the record shows "Used an officer's correction of an earlier case" and how it changed the decision |
| **Private logs** | `docker compose logs backend`, and search for any phone number of a victim |

## Tech stack

| Part | Made with |
|---|---|
| Backend | Node.js 24, TypeScript, Fastify, PostgreSQL 17, Zod |
| Website | Next.js 16, React 19, Tailwind CSS 4, SWR |
| AI | Claude Opus 5.6 and Claude Sonnet 5.6, through the Anthropic API |
| Deployment | Docker Compose, Caddy, GitHub Actions |

```
backend/src/   events    receives events from the city
               worker    the job queue in PostgreSQL
               cases     what to do with each message and case
               ai        all questions to Claude, with their cost
               trace     follows the money
               facts     calculates what matters about an account
               rules     bank documents as data, and which one is valid
               actions   requests to banks and callers, and silent banks
               portal    the website's API and its privacy rules
frontend/src/  app       pages
               components, lib
deploy/        Docker Compose, Caddy and the deploy script
docs/          architecture and decisions
```

## AI we use

**In the product**

| Model | For |
|---|---|
| Claude Opus 5.6 | Judging thefts and releases, turning bank documents into rules |
| Claude Sonnet 5.6 | Reading messages and files, writing replies and reports, answering questions |

We use them as they are. We trained no model.

**To build it:** Claude Code.

## Credits

Anthropic SDK and TypeScript (Apache 2.0). Fastify, @fastify/cookie, node-postgres, Zod, tsx, Next.js, React, SWR, Tailwind CSS and ESLint (MIT). Lucide icons (ISC). Anek Bangla by Ek Type (SIL Open Font License). PostgreSQL, Caddy, Node.js and Docker.

All people, banks, accounts and messages are fictional.
