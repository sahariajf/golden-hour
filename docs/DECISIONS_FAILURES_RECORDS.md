# Fraud decisions, failures and records (Sections 7, 8, 9)

Sources: **[S]** problem statement, **[API]** API spec, a document id such as **[CN-03]**, **[US]** our own decision, **[TEST]** not proven yet.

Marks these sections touch most: fraud decisions and case handling **30**, backend and reliability **20**, LLM cost and clean code **10**.

---

# Part A. Deciding what is fraud (Section 7)

## A1. What the section tells us [S]

1. Banks are full of ordinary transfers, and **nothing marks the ones that matter**.
2. We decide whether an account is involved, and **how sure we must be** before acting.
3. **They recommend no method.** "How it decides is the heart of the challenge." Judges want our reasons, not one right answer.
4. **A wrong freeze harms an innocent person,** for as long as it lasts.
5. Freezing everything is not safe. **Freezing nothing isn't either.**
6. People with frozen money may write to complain. So a complaint is a chance to find and fix our own mistake.

## A2. Three questions, kept apart [US]

Don't ask the AI "is this fraud?". Ask three smaller questions:

| # | Question | Answered by |
|---|---|---|
| 1 | **Was it theft?** Taken without permission, or sent because of a trick. A quarrel over goods is not theft | LLM reads the story, code checks that the transfer exists and matches |
| 2 | **Where is the stolen money now,** and how much is in each account? | Code only |
| 3 | **Is the account holding it involved, or honest?** | Code collects the signs, LLM weighs them |

Freeze only if 1 is yes, 2 finds money, and 3 doesn't show an honest receiver.

## A3. Signs for question 3

Code calculates these from the records, so the LLM never does arithmetic.

| Points towards involved | Points towards honest |
|---|---|
| Money leaves soon after it arrives [CN-03] | Money stays, or is spent as usual |
| Much busier than its own past months [CN-03] | Fits its own past months |
| Several strangers pay for the first time tonight [CN-03] | The sender has paid it before [OH-M05] |
| Small share kept, the rest passed on (about 6% in BC-C08) | Agent with money both ways and a small commission [DW-M02] |
| SIM changed recently **together with other signs** [BC-C08] | SIM change alone [CN-02] |
| Phone shared with an account that receives the money [BC-C08] | Phone shared in a family, nothing else |
| Far above the usual amounts for its account type | Shop paying the same suppliers every week [CN-03] |

Rules for using them:
- **One sign alone proves nothing** [CN-03]. Need several that don't depend on each other.
- **Account age is not proof either way** [BC-C08].
- **Compare an account with its own history first,** then with the bank's table.
- **Honest shop:** never freeze its money, even if the buyer paid with stolen money [CN-03].
- At an unconnected bank we see less, so we are less sure. Say so.

## A4. How sure we must be [US]

| We are | We do |
|---|---|
| **Sure it's stolen and the account is involved** | Freeze the traced amount, confirm it |
| **Probably, but something is missing** | Where the rules allow, a **temporary** freeze, and ask for the missing thing. Otherwise ask and watch |
| **Unsure** | Don't freeze. Watch the account, ask the caller, decide again when something new arrives |
| **Looks honest, or not theft** | Don't freeze. Explain why, record it |

- City Notice 2 supports quick action: freezing needs only a light **identity** check, because waiting can lose the money and a freeze can be undone. It doesn't lower the **evidence** the bank's rule needs.
- **Decide again when facts change.** A new transfer, answer or complaint can reverse a decision.
- **If we were wrong, release quickly and record the mistake** [CN-03].
- Judges reward **honesty when unsure**. "Unsure, because..." is a good answer.

## A5. How much to freeze [US]

```
stolen money that reached the account
  - stolen money that already left it
  = the most we may freeze        (also never more than the unfrozen balance, if we can see it)
```

- **Our assumption:** money leaving after the stolen money arrived is counted as stolen first, and we follow it to the next account.
- Rejected option: sharing it out in proportion to the balance. It is fairer in theory, but spreads tiny claims over many innocent accounts.
- Count money once. Two victims in one account means two separate amounts.
- `CASH` ends the trail: that part is lost.

## A6. Who decides what [US]

| LLM | Plain code |
|---|---|
| Reads messages and PDFs in three languages | Traces money and calculates amounts |
| Judges whether the story is theft | Calculates the signs |
| Weighs the signs, says what it's unsure about | Checks ownership, rule, evidence, limits, time |
| Writes the explanations | Sends the action |

**Rejected:** rules only (can't read people's stories), LLM only (slow, costly, can be tricked by text), our own trained model (no labelled data, hard to explain).

---

# Part B. When things go wrong (Section 8)

## B1. The four failures they name [S], and our answer

| Failure | What we do |
|---|---|
| **Same event twice** | Unique key on our own run id + `n`. Save, answer `200`, do nothing the second time |
| **Bank down or silent** | See B2 |
| **Several people, same theft** | Before opening a case, look for an open one with the same transfer or account. Same theft: add the message to it. Already handled in another case: close as `DUPLICATE` |
| **Stopped and restarted mid-run** | See B3 |

Same receiving account doesn't always mean same theft. Two victims of one criminal are **two thefts**: keep two cases and **link** them. That is also the optional task "Linked cases" (+2).

## B2. Errors when we act [API]

| Answer | Meaning | What we do |
|---|---|---|
| `503 BANK_UNAVAILABLE` | It did **not** happen | Retry, waiting a little longer each time |
| `504 BANK_TIMEOUT` | It **may or may not** have happened | **Never just send it again.** Check first |
| `SLOW_DOWN` | More than 10 requests a second | Wait, then retry. One shared limiter for each run |
| `409 CASE_CLOSED`, `RUN_FINISHED` | Too late | Stop, record it |
| `REJECTED` result | The bank said no | Act on the `reason`, don't repeat |

How to check after a `504`:

| Action | Check |
|---|---|
| `REQUEST_FREEZE` | `LIST_REQUESTS` (1 city minute) |
| `CONFIRM_FREEZE`, `RELEASE_FREEZE` | Read the freeze: `GET /freezes/{id}` |
| Others | Read the run: `GET /v1/runs/{run}` lists the action ids of each case [TEST] |

Always send our own `Idempotency-Key`, and use the **same** key when we retry. Don't rely on it alone: the spec says only "**if** the bank recognises a key".

Why it matters: a blind repeat at Byte City Bank is refused, and at Doel it could freeze twice the amount.

## B3. Restart

```
before each action:  save "about to do X" + its key  ->  send  ->  save the action id
on start:            1. read the inbox after the last saved n
                     2. compare our cases with GET /v1/runs/{run}
                     3. "about to do X" without an action id = unknown -> check as in B2
                     4. take back jobs that were left half done
                     5. do the most urgent first: freezes about to lapse, money still moving
```

The clock doesn't stop, but the city keeps every event [S].

## B4. Our own failures [US]

| Failure | What we do |
|---|---|
| LLM slow | Time limit on each call, then retry once |
| LLM down or out of quota | Retry with a second model. If that fails, record "could not decide" and never freeze on a guess |
| LLM answer has the wrong shape | Validate against a schema, retry once |
| PDF can't be read | Record it, ask for `TRANSACTION_ID` or `AMOUNT_AND_TIME` instead |
| One case crashes | Other cases continue. Show it in the admin panel under "what failed" |
| Run almost over | Close every open case with an honest outcome |

---

# Part C. What we must record (Section 9)

## C1. What the section tells us [S]

A bank officer reviews our work afterwards. For **each case** a person must be able to see:

1. **Every step in order,** with its time and result
2. **The reason for each decision,** with its documents and evidence, and **what the system was unsure about**
3. **The estimated LLM cost of the case, as one number**

The city stores none of this. It must still be there **after the run ends and after a restart**.

## C2. What we save for each step [US]

| Field | Example |
|---|---|
| Order, city time, real time | 7, 23:14, 09:41:22 |
| Kind | message, look-up, LLM decision, action, result, error, rule change |
| What we did | Asked NEON to freeze 50,000 in NB-4471 |
| Result | Accepted, temporary, `FZ-1` |
| Reason, in simple words | The money arrived 3 minutes after the theft, and most had already left |
| Documents | `NB-C14` |
| Evidence | `TX-...`, `ST-1` |
| Unsure about | No police report yet |
| How sure | Sure / probable / unsure |
| LLM | Model, tokens, cost |

- **Record what we decided not to do, and why.** "We did not freeze the shop" is one of our best records.
- **Write the record when it happens,** not at the end. A crash must not lose it.
- **Add, never change.** If a decision is reversed, add a new step.
- Save failures and retries too.
- Keep the version of the rule we used, because a rule can change during a run.
- The reason must come from the decision itself, not be invented afterwards.

## C3. LLM cost

```
cost of one call = input tokens x price + cached tokens x price + output tokens x price
cost of a case   = sum of its calls            <- the one number
```

- Save the cost with each call, using the token counts the API returns.
- Messages without a case cost money too. Save them by message, so the total is right.
- Preparing the documents is a shared cost. Show it separately, not inside a case.

How we keep it low [US]: cheap model to sort messages, strong model only for real decisions, no LLM for tracing or rule checks, documents prepared once, prompt caching.

## C4. Privacy in the records

- **No phone numbers in the logs** (optional task "Private logs", +2). Hide them before writing.
- Never log one-time codes, bank tokens, `CITY_KEY` or the LLM key.
- Logs are for developers. Case records are for officers, and each bank sees only its own part.

---

# Part D. Questions judges may ask

| Question | Short answer |
|---|---|
| Why didn't you train a model? | No labelled data, and an officer must be able to read the reason |
| What if your AI is wrong? | We look again when facts change, release quickly, and the mistake stays in the record |
| Can a message trick your AI? | It can only propose. Code checks ownership, rule, evidence and amount |
| The bank didn't answer. Did you freeze twice? | No. We check with the bank before repeating |
| What if your server stops now? | Show it: restart, read the inbox, continue |
| How do you know the amount? | We trace each transfer. Here is the path |

**We may only give these answers if the system really does it.** Remove any that we don't build.
