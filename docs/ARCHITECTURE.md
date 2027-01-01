# Architecture

1. [The parts](#1-the-parts)
2. [What happens to a message](#2-what-happens-to-a-message)
3. [A theft case](#3-a-theft-case)
4. [Choosing the bank's rule](#4-choosing-the-banks-rule)
5. [When something fails](#5-when-something-fails)
6. [Who sees what](#6-who-sees-what)
7. [Data](#7-data)
8. [Deployment](#8-deployment)

## 1. The parts

```mermaid
flowchart TB
  City["Byte City API<br/>Test Runner or Evaluator"]
  subgraph Backend["Backend, one Node.js process"]
    Events["events<br/>check the key, save event and job together, answer 200"]
    Worker["worker<br/>up to 16 jobs at once, one per case"]
    Cases["cases<br/>read, assign, theft, release, question, close"]
    Trace["trace + facts<br/>money and signs, no AI"]
    Rules["rules<br/>which document is valid today"]
    Actions["actions<br/>send, check silent banks"]
    AI["ai<br/>fixed answer shape, time limit, second model, cost"]
    Portal["portal<br/>sign-in, privacy"]
  end
  DB[("PostgreSQL")]
  Claude["Claude<br/>Opus 5.6 and Sonnet 5.6"]
  Web["Website<br/>Next.js"]
  City -- events --> Events --> DB
  DB --> Worker --> Cases
  Cases --> Trace
  Cases --> Rules
  Cases --> AI --> Claude
  Cases --> Actions -- at most 9 requests a second --> City
  Trace -- look-ups --> City
  Web --> Portal --> DB
```

**Lanes.** Every job belongs to a lane, and each case is a lane. Jobs of one lane never run at the same time, so an answer of a bank can't change a case while we decide about it. Different cases run side by side.

## 2. What happens to a message

```mermaid
flowchart TD
  M["Message arrives"] --> L["Code looks up: named payment, recent payments,<br/>frozen money, open cases"]
  L --> U["Sonnet reads the message and its PDFs"]
  U -->|question or thanks| Q["Find the document or notice,<br/>answer, no case"]
  U -->|"theft, release,<br/>quarrel, court paper"| S{"Open case about<br/>the same theft?"}
  S -->|yes| J["Add the message to it"]
  S -->|no| O["Open a case"]
  O --> T["Theft: section 3"]
  O --> R["Release: who owns the account?<br/>do the records support the story?"]
  O --> X["Quarrel or court paper:<br/>explain and close"]
  R -->|yes| R1["Lift the freeze"]
  R -->|no| R2["Keep it, and say what would help"]
```

Ids that the AI names are checked against the bank records before we use them.

## 3. A theft case

```mermaid
flowchart TD
  A["Something is new:<br/>message, answer, transfer, rule, bank reply"] --> B["Follow the money"]
  B --> C["Ask the caller early,<br/>if a bank will need a statement"]
  C --> D["Calculate facts about each account"]
  D --> E{"Did facts change<br/>that matter?"}
  E -->|yes| F["Opus judges: is it a theft?<br/>each account: involved, honest or unsure,<br/>and how sure"]
  E -->|no, no cost| G
  F --> G{"Decision"}
  G -->|"theft, account involved"| H["Freeze by the bank's rule"]
  G -->|unsure| I["Watch the account, ask the caller"]
  G -->|"no theft, or honest"| K["Don't freeze.<br/>If we already did, lift it"]
  H --> N["Renew or confirm"]
  N --> Z["Close: letter, report, evidence"]
  K --> Z
  I -.-> A
  N -.-> A
```

This isn't one long script. **Each time something new arrives, we look at the whole case again** with what we know now. Steps that are done are skipped. That is why a restart, a late police report or a changed rule needs no special path.

**Following the money.** Money that leaves after a theft counts as stolen first, until all of it has left. Small ordinary payments are left out, frozen money can't leave, honest accounts end the trail, and with several victims in one account the money that came first leaves first.

**A case with a freeze stays open until shortly before the end of the run.** A bank can change its rule at any time, and a closed case can't confirm a freeze again. The victim gets the good news at once.

## 4. Choosing the bank's rule

```mermaid
flowchart TD
  D["97 documents: English, Bangla, text, PDF, one scan"] -- once --> A["Opus turns each rule into data:<br/>evidence, limits, duration, channel"]
  A --> S["Saved and kept in memory"]
  S --> C1{"From this bank<br/>or the city office?"}
  C1 -->|yes| C2{"In force today, not<br/>withdrawn or replaced?"}
  C2 -->|yes| C3["Circular before manual,<br/>then the newest"]
  C3 --> C4{"Do we have the<br/>evidence it asks for?"}
  C4 -->|yes| F["Send the request"]
  C4 -->|no| G["Ask the caller, get approval,<br/>or use a temporary freeze"]
  C1 -->|no| N["Ignored"]
  C2 -->|no| N
  RC["A bank changes a rule"] -- only the new document --> A
```

Checking a rule uses no AI. If a bank's answer disagrees with its document, we believe the bank: for example, we learn how long its temporary freezes really last.

## 5. When something fails

```mermaid
sequenceDiagram
  participant W as Our worker
  participant DB as PostgreSQL
  participant B as Bank
  W->>DB: save "about to freeze"
  W->>B: freeze 50,000 Tk
  B--xW: no answer
  Note over W: It may have worked. Never just repeat it.
  W->>DB: mark as unknown
  W->>B: which requests did you receive?
  alt the bank has it
    B-->>W: accepted, FZ-1
    W->>DB: save the freeze
  else the bank doesn't have it
    B-->>W: nothing
    W->>B: freeze 50,000 Tk
  end
```

| Failure | What we do |
|---|---|
| The same event twice | The database keeps one |
| Bank is down | It didn't happen, so we try again |
| Our backend stops | Unfinished jobs start again, missed events are read, interrupted requests are checked with the bank |
| One AI model fails | The other one tries. Without an answer, nothing is frozen |
| Bank rejects | We act on the reason, and never send the same request again |
| A new Test Runner starts from `R-1` again | New bank tokens mean a new run, with our own run number |
| One case fails | The others go on, and the admin sees it |
| We judged wrongly | New facts or an officer's correction change the decision, and we ask the bank to lift our freeze |

## 6. Who sees what

A case can cross several banks. Each bank gets what it needs to act and to explain its own freeze, and no more.

| | Bank where the customer wrote, or whose account was robbed | Other bank in the case | Bank not in the case | Admin |
|---|---|---|---|---|
| That the case exists | yes | yes | **no** | yes |
| Path and amounts of the stolen money | yes | yes | no | yes |
| A short summary of the report | yes | yes | no | yes |
| Why we believe it is a theft | yes | no | no | yes |
| The customer's words, name and our letter | only the bank they wrote to | no | no | yes |
| Owner and reasons about an account | own accounts | own accounts | no | yes |
| Ordinary payments of a watched account | own accounts | own accounts | no | yes |
| What an officer wrote as a correction | own bank | own bank | no | yes |

- The bank comes from the sign-in, never from the request.
- "Not there" and "not yours" give the same answer, so nobody can find out which cases exist.
- Access is read again for each request, so suspending a bank works at once. Our work on its cases goes on.
- Code: [`backend/src/portal/privacy.ts`](../backend/src/portal/privacy.ts). Tests: [`portal.test.ts`](../backend/src/portal/portal.test.ts).

**Callers** hear only about their own accounts. The model that writes to them gets only the facts they may hear, so it can't give away the rest.

## 7. Data

```mermaid
erDiagram
  runs ||--o{ events : has
  runs ||--o{ messages : has
  events ||--o| jobs : becomes
  cases ||--o{ messages : "is about"
  cases ||--o{ steps : records
  cases ||--o{ actions : sends
  cases ||--o{ evidence : collects
  cases ||--o{ freezes : makes
  cases ||--o{ llm_calls : costs
  cases ||--o{ case_links : "shares an account"
  cases ||--o{ corrections : "is corrected by"
  documents ||--o| document_readings : "read by AI"
  banks ||--o{ users : employs
  banks ||--o{ notices : writes
  users ||--o{ sessions : opens
  users ||--o{ corrections : writes
```

`steps` is the record for bank officers: what we did, when, why, with which document and evidence, and what we were unsure about. Rows are only added. `llm_calls` holds the tokens and price of every AI call, so the cost of a case is one sum.

## 8. Deployment

```mermaid
flowchart LR
  P["Push to main"] --> T["GitHub Actions<br/>types, tests, build"]
  T --> I["Images"]
  I -- "a key that can only deploy" --> S
  subgraph S["Server, Docker Compose"]
    C["Caddy"] --> B["Backend"]
    C --> F["Website"]
    B --> D[("PostgreSQL<br/>saved volume")]
  end
  V["Browser, Byte City"] -- HTTPS --> C
```

The database can't be reached from outside. Every container has a memory and CPU limit and starts again by itself.
