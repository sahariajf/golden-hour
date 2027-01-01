# Golden Hour: problem and solution

Our plan for Mission 02. Everything here is a **design**: nothing is built or tested yet.

Details are in: [HOW_A_RUN_WORKS.md](HOW_A_RUN_WORKS.md) · [BANKS_AND_CALLERS.md](BANKS_AND_CALLERS.md) · [DECISIONS_FAILURES_RECORDS.md](DECISIONS_FAILURES_RECORDS.md)

---

# Part 1. The problem

## 1.1 In one paragraph

Thieves steal money from a bank customer, move it through several banks in minutes, and take it out as cash. After that it is gone. The time between the theft and the cash-out is the **golden hour**. Five banks each see only their own part and have their own rules, so none can stop it alone. They want **one AI service, shared by all of them**, that reads customers' messages, follows the money, gets the right bank to freeze it, and explains everything, with nobody helping it.

## 1.2 Who needs what

| Who | Problem today | What they need from us |
|---|---|---|
| **Victim** | The bank is slow, the money disappears | Fast action and a clear answer in their language |
| **Innocent account owner** | Money frozen because of a lie or a mistake | Not to be frozen, or to be released quickly |
| **Bank officer** | Too many messages in three languages | Work done automatically, with reasons they can check |
| **Bank** | Sees only its own accounts, requests arrive without proof | Correct requests that follow its own rules |
| **Our company** | | Manage the banks, see failures and cost |

## 1.3 Why it is hard

1. **Speed.** One city minute is 9 real seconds. A freeze usually takes 54 seconds, even if we decide at once.
2. **Nothing is labelled.** No record says "stolen", and no message says "lie".
3. **Both mistakes hurt.** Too slow loses the money. Too eager freezes an innocent person.
4. **Five sets of rules.** They differ, can be old or fake, and can change during a run.
5. **Callers can't simply be trusted.** They forget, get things wrong, or lie, and text may try to give our AI orders.
6. **Things break.** Events repeat, banks go silent, our server restarts, and the clock never stops.

## 1.4 What we conclude

> This is not a chatbot, and not only a fraud detector. It is a **race against time in which every action needs a reason and proof**.

So we need fast code for facts, AI for judgement, and a record of everything.

---

# Part 2. Our solution

## 2.1 The main idea

**AI understands and judges. Code finds the facts, checks the rules and acts.**

| AI (Claude) | Code |
|---|---|
| Reads messages and PDFs in Bangla, Banglish and English | Receives events, never twice |
| Turns bank documents into structured rules, once | Traces money and calculates amounts |
| Judges: theft or not, involved or honest, how sure | Picks the valid rule, checks evidence, limits and ownership |
| Writes replies and reports | Sends, checks and repeats actions safely |

The AI **proposes**. Nothing happens until code has checked it. A message can therefore influence an opinion, but can't give an order.

## 2.2 Architecture

```mermaid
flowchart LR
  City["Byte City<br/>(Test Runner / Evaluator)"]
  subgraph Droplet["Our server"]
    API["Event API<br/>save, answer 200"]
    DB[("PostgreSQL<br/>events, jobs, cases,<br/>steps, rules, costs")]
    W["Worker<br/>handles one case at a time"]
    T["Money tracer"]
    R["Rule engine"]
    X["Action sender<br/>retry, check, limit"]
    P["Portal API<br/>login, who sees what"]
    F["Front end<br/>admin panel, bank portal"]
  end
  L["Claude API"]
  City -- events --> API --> DB
  DB --> W
  W --> T
  W --> R
  W <--> L
  W --> X
  X -- look up, act, close --> City
  F --> P --> DB
```

## 2.3 What happens to one message

```mermaid
flowchart TD
  M["Message arrives"] --> U["AI: understand it"]
  U -->|question or spam| Q["Reply, no case"]
  U -->|theft| D{"Same theft<br/>already open?"}
  D -->|yes| A["Add to that case"]
  D -->|no| C["Open a case"]
  C --> G["At the same time:<br/>trace the money, ask the caller"]
  U -->|wants money released| V["Open a case, check identity,<br/>story and records"]
  G --> J["AI: judge each account<br/>from facts made by code"]
  J -->|sure, or probable| K["Code: valid rule? evidence? amount?"]
  J -->|unsure| H["Watch and ask"]
  J -->|honest, or not theft| N["Don't freeze, explain"]
  H -->|something new| J
  K --> Z["Freeze, then confirm"]
  Z --> E["Close: reply, bank report, evidence"]
  N --> E
  V --> E
```

**A case is looked at again each time something new arrives:** an answer, a transfer, a rule change, a rejection. We don't follow one fixed script.

## 2.4 How we decide

1. **Was it theft?** AI, from the story and the matching transfer.
2. **Where is the money now, and how much?** Code only.
3. **Is the holder involved or honest?** Code calculates the signs, AI weighs them.

| How sure | What we do |
|---|---|
| Sure | Freeze the traced amount and confirm it |
| Probable, something missing | Temporary freeze where the rules allow it, and ask for the rest |
| Unsure | Watch, ask, decide again |
| Honest, or not theft | Don't freeze, and record why |

One sign alone never proves anything. If we were wrong, we release quickly and keep the mistake in the record.

## 2.5 Use of AI

| Job | Model | When |
|---|---|---|
| Understand a message | Claude Sonnet 5.6 | Every message |
| Read a PDF | Sonnet 5.6 | When there is a file |
| Judge a case | Claude Opus 5.6 | Only for real cases, when facts changed |
| Write replies and reports | Sonnet 5.6 | At the end of a case |
| Turn documents into rules | Opus 5.6 | Once, and for each rule change |

- Every answer must match a fixed schema, or it is rejected.
- Each call has a time limit. If the model fails we try another one, and **never freeze on a guess**.
- The model that writes replies gets **only the facts that caller may hear**.
- **Why not the cheaper Haiku 5.5?** We tested three Banglish messages, three times each. Haiku read "Ami chatro porai" (I teach students) as "I am a student", and "koyta theke" (from what time) as "until what time", every time. Sonnet and Opus were right every time. A wrong job could keep an innocent person's money frozen, and Sonnet costs only about $0.0005 for such a short message. Haiku did read our one scanned page correctly.

### No RAG for rules

| Job | How | Why |
|---|---|---|
| **Freeze and release rules** | AI turns each rule into data once. Code picks the valid one | Search finds text that *looks* similar, so it could return the fake `FC-02` or the old `BC-M03` |
| **Customer questions** | AI sees a one-line summary of every document and bank notice, picks 1 to 3, and answers from their full text | 97 documents fit in one list. No vector database, and a Banglish question can find an English document |

Example of a rule as data: `{ "bank": "DOEL", "basis": "DW-C11", "needs": ["TRACE"], "max_per_request": 50000 }`

Rules stay in memory, so a check takes about a millisecond and uses no AI. After a rule change, the AI reads only the new document. Freezes at that bank wait a few seconds, everything else continues.

### How we beat the clock

9 seconds is the length of a city minute, not a limit for our answer. A freeze takes about 54 seconds at the bank, so we can only cut **our own** delay:

1. Trace the money while the AI reads the message.
2. Ask `HOW_IT_HAPPENED` and watch the account as soon as it looks like theft.
3. Only two AI calls before a freeze: understand, judge. Replies are written afterwards.
4. Short AI answers, with a time limit.
5. Many cases at once, the most urgent first.
6. Watched accounts tell us at once when money moves.

| Target (not measured yet) | Step |
|---|---|
| 0 s | Message arrives |
| 1 s | Money traced |
| 3 s | AI understands it, we ask the caller and watch the account |
| 8 s | AI has judged it, freeze sent |
| about 62 s | Freeze active |

If the bank also needs the caller's statement: about 110 s. If Opus is too slow, we lower its effort or use Sonnet 5.6.

## 2.6 Data we keep

PostgreSQL runs **on the droplet**, next to the backend. Rejected: a hosted database such as Neon, because every query would cross the network, and a network problem could separate the backend from its data during a run.

| Table | What is in it |
|---|---|
| `runs`, `run_banks` | Our own run id, speed, end time, connected banks |
| `events` | Every event, unique by our run id + `n` |
| `jobs` | Work waiting, with a time to run it |
| `messages`, `cases`, `case_links` | Who wrote, which case, linked cases |
| `steps` | Everything we did and why, in order. Only added, never changed |
| `actions` | What we asked the city, its key, state and result |
| `money_trail` | Each transfer we followed, and the stolen part of it |
| `freezes` | Amount, kind, state, when it ends |
| `documents`, `rules` | Library and extracted rules, with changes kept per run |
| `llm_calls` | Model, tokens, cost, case or message |
| `banks`, `users`, `sessions` | Portal accounts |
| `notices` | The banks' own notices |

## 2.7 Front end

| Admin panel | Bank portal |
|---|---|
| Sign in | Sign up, wait for approval, sign in |
| Approve and suspend banks | Cases and freezes of this bank, **urgent and unsure ones first** |
| Activity across banks, what failed | A case step by step: reason, document, evidence, doubt |
| LLM cost, total and per case | Money map: where the money went, and what was frozen |
| | Add, replace and remove notices, and read the bank documents |

**What each bank may see** (checked on the server, not only hidden on the page):

| A bank sees | It doesn't see |
|---|---|
| Cases where its customer wrote, or the money touched its accounts | Any other case |
| Full details of its own accounts | Owner, phone or balance at another bank |
| The path and amounts at other banks, because it must understand the freeze | The customer's full message, if they wrote through another bank. It gets a summary |

Why: a bank needs enough to act and to explain its freeze, and no more.

## 2.8 When something fails

| Failure | Answer |
|---|---|
| Event twice | Saved once |
| Bank down (`503`) | Try again later |
| Bank silent (`504`) | Check whether it worked, then decide |
| Restart | Read missed events, compare with the city, continue unfinished work |
| AI fails | Another model, otherwise "could not decide" |
| One case crashes | The others continue, and the admin sees it |

## 2.9 Deployment

- One DigitalOcean droplet with Docker Compose: Caddy, backend, front end, PostgreSQL.
- The droplet is shared with another live site, so our containers have memory and CPU limits and listen only inside the server. The server's own Caddy gives us HTTPS.
- GitHub checks, builds and deploys each push to `main`. Its key can run only `deploy/deploy.sh`, which goes back to the previous version if the new one doesn't start. We switch deployment off before the deadline.
- Containers start again by themselves. The database is on a saved volume.
- **Testing the deployed version:** the Test Runner on our laptop can't be reached from the droplet. So we also run the Test Runner **on the droplet**, closed to the internet.
- For judging we change only `CITY_URL` and `CITY_KEY`.

## 2.10 Code

One GitHub repository, in TypeScript:

```
backend/   src/events     receive and save events
           src/worker     jobs and case flow
           src/city       Byte City API client, limits, safe actions
           src/trace      money tracing
           src/rules      documents, rules, which rule applies
           src/ai         prompts, schemas, model calls, cost
           src/records    steps and reasons
           src/portal     login, permissions, portal API
frontend/  admin panel and bank portal (Next.js)
docs/      this design and the diagrams
```

Small files with one job each, clear names, tests for tracing and rules, no secrets in the repository.

---

# Part 3. Choices we can defend

| We chose | We rejected | Why |
|---|---|---|
| AI judges, code acts | AI agent that calls everything itself | Slower, costs more, and text could trick it into acting |
| | Rules only | Can't understand people's stories |
| No trained model | Training our own | No labelled data, and hard to explain to an officer |
| PostgreSQL only | PostgreSQL + Redis | One source of truth, simpler restart |
| Rules extracted once | Searching documents for every freeze | Faster, cheaper, same answer every time |
| Two sizes of model | The strongest for everything | Money spent only where it matters |
| One server | Many services | Few hours, small load, easy to restart |
| Stolen money counted as leaving first | Sharing it in proportion | Keeps the trail clear, avoids small freezes on many innocent people |

## Limits we admit

- One server: if it is down, we only catch up afterwards.
- At an unconnected bank we can't see where the money goes next.
- "Stolen money leaves first" is an assumption, not a fact.
- How sure the AI says it is hasn't been measured. We can only test it on the practice cases.
- A very convincing liar with matching records can still fool us. Quick release limits the harm.

---

# Part 4. What we build, and when

| Time | Backend | Front end and deployment |
|---|---|---|
| 9:30–10:15 | Event API, database, jobs, connect banks | Repository, droplet, Docker, first deployment |
| 10:15–11:30 | City client, tracing, rules, freeze. Goal: `test-1` | Login, bank approval, case list |
| 11:30–1:00 | AI understanding and judging, release, replies. Goal: `test-2` to `test-4` | Case page with steps, LLM cost |
| **1:00–2:30** | **Break** | **Break** |
| 2:30–3:15 | Failures, restart, rule change. `test-7` and `test-8` at 9 seconds | Notices, money map |
| 3:15–3:40 | Fix only what is broken | README, diagrams, demo accounts |
| **3:40** | **Evaluator URL and key set and tested. Stop changing code** | **Fill in the form** |

**Must work:** events, banks, tracing, correct freezes, reasons and records, both panels, deployed.
**Should work:** releases, restart, rule changes, notices.
**If time allows:** Linked cases, Money map, Private logs (+2 each). Officer corrections last.

If we are late, we cut from the bottom of this list, **never the records or the deployment**.

## Still open

1. Is the Claude credit for the API Console? What are its rate limits?
2. Droplet: memory, CPUs, region, anything else running on it?
3. Do we have a domain for HTTPS?
4. How many of us are building, and who takes which column?
