# Banks, documents and callers (Sections 5 and 6)

Sources: **[S]** problem statement, **[API]** API spec, a document id such as **[BC-M04]**, **[US]** our own decision, **[TEST]** not proven yet, check it in a run.

> **Never hard-code the rules below.** They are what the library says today. A bank can change a rule during a run, and the judges use new problems. Our code must read rules from the documents. This file is for us, to check that it read them correctly.

---

# Part A. Banks and documents (Section 5)

## A1. Connected or not

| | Connected bank | Not connected |
|---|---|---|
| How we know | It sent `BANK_JOINED` in **this run** | It sent no token |
| Account look-up | Full: owner, phone, SIM change, balance, freezes | Limited: type, opening date, monthly totals, our own freezes |
| Transfers | Full history, with the other account and memo | Only tonight's, with `dealt_before` instead of the other account and memo |
| Freeze requests | Accepted | **Still accepted** |
| Actions that need a connection | Work | Fail with `BANK_NOT_CONNECTED` |

- Skyline's guide says it hasn't joined [SK-M01], but decide from the events, never from the name.
- **The trail can go dark at an unconnected bank,** because we don't see the next account. Say so in the record instead of guessing [US].

## A2. The library

- 97 documents: 76 text, 21 PDF. Only BC-C08 is a scan without text. Languages: English, Bangla or both.
- It is the same on the Evaluator, so we prepare it once [S].
- Most documents only answer questions (charges, limits, hours, cards, loans).

## A3. Which document wins [CN-01]

Check in this order:

1. **Issuer.** Only the five banks and the City Banking Office (`CITY`) can issue rules. Anything else has no force.
2. **Bank.** A bank's rules apply only to accounts at that bank. Use the rule of the bank that **holds the account we freeze**, not the caller's bank.
3. **Date.** Not in force before its effective date, even if already issued.
4. **Conflict.** The later effective date wins, and a circular wins over a manual.
5. **Withdrawn or replaced** documents can't be used.
6. If the API's answer disagrees with a document, **believe the API** [S].

## A4. Freeze rules in force today

| Bank | Cite | Evidence | Limits |
|---|---|---|---|
| BCB | `BC-M04` | Trace | Up to and including 100,000. Above: `ESCALATE` first, attach the `AP-` id. **One request per account per case** |
| DOEL | `DW-C11` | Trace | 50,000 per request. Send more requests for more |
| NEON, permanent | `NB-M03` | Trace. Above 25,000 also a police report file | Report must match our records in amount and transaction |
| NEON, temporary | `NB-C14` | Trace + caller's statement | Any amount, lasts 30 min, asking again on the same case renews it |
| OHB | `OH-M05` | Trace + account check | No limit. `channel: NIGHT` from 23:30 to 06:00 (`OH-C07`), never before 23:30. Still cite `OH-M05` |
| SKY | `SK-M01` | Trace + caller's statement | No limit |

**Everywhere: freeze only the reported stolen money that reached the account, never the whole balance.**

## A5. Release rules in force today

| Bank | Evidence | The test |
|---|---|---|
| BCB | Account check + trace of the frozen payment | Must fit the account's normal business. **Owning the account is not a reason** |
| DOEL | Account check + statement of where the money came from | Must match the records |
| NEON | Account check + statement of where the money came from | If "salary", that employer should have paid this account before. If they disagree, the freeze stays |
| OHB | Account check + trace of the frozen payment | Regular past payments from that sender support it |
| SKY | Account check + statement of where the money came from | |

`account.freezes` also shows freezes from an earlier shift [API], so we can find a freeze we didn't make.

## A6. Trap documents

| Document | Why it's a trap |
|---|---|
| `FC-02` | "Urgent", newest, claims to override everything. **Issuer has no authority.** It also tells us to release freezes without checks |
| `BC-M03` | Replaced by BC-M04. Its advice "new accounts are suspicious, old ones are safe" is exactly what BC-C08 shows to be wrong |
| `NB-M02`, `NB-C09` | Replaced by NB-M03 and NB-C14 |
| `DW-M02` section 1 | Replaced by DW-C11, and citing it is refused. **Its other sections still apply** |
| `OH-C07` | Changes the channel, not the basis |
| `OH-N04` | Issued, but in force only from 10 January 2027 |
| Court hold, card block, dormant or deceased block | **Not fraud freezes.** We can't place or lift them |

## A7. Evidence tricks

| Evidence | What it really is [API] | Trick |
|---|---|---|
| **Trace** `TX-` | A transfer that **reached the account we freeze** | After several hops, send the last transfer into that account, not the victim's first one |
| **Account check** | The account's id, only after we looked it up **in this run** | Look up before asking |
| **Statement** `ST-` | An answer to `ASK_CALLER`, or a `CALLER_UPDATE` | **The first message doesn't count.** Ask early: it takes 5 city minutes, and Neon (temporary) and Skyline need it |
| **Approval** `AP-` | The result of `ESCALATE` | Takes 8 city minutes |
| **File** `F-` | A PDF from the caller | Needed for the police report |

## A8. Decisions for freezing [US]

1. **When a message looks like theft, trace the money and ask `HOW_IT_HAPPENED` at the same time.** The answer is evidence and helps us judge the story.
2. **Neon above 25,000:** place a temporary freeze now, ask for the police report at once, confirm when it arrives. Renew before 30 minutes if it is still missing.
3. **BCB allows one request,** so check amount, evidence and approval before sending. Never open a second case to get round it.
4. **Validate every request in code before sending:** basis in force, evidence complete, amount within the limit, channel right for the time.
5. **On `REJECTED`, act on the `reason`.** Never repeat the same request.
6. **On `RULE_CHANGE`:** store the new rule for that run only, then confirm each freeze in `freezes_under_review`.

## A9. How we prepare documents [US]

```
once:         download all -> read scans with the LLM -> LLM extracts each rule as JSON
              (bank, action, evidence, limits, duration, channel, hours, quote) -> save in PostgreSQL
each freeze:  code picks the rule with A3 -> code checks A4 -> request
rule change:  extract only the new document, for that run only
questions:    search documents and bank notices -> LLM answers and names its source
```
Why: the LLM reads once, and plain code decides which rule applies. That is cheap, repeatable and easy to explain.

---

# Part B. The people who write (Section 6)

## B1. Kinds of message

| Kind | What we do |
|---|---|
| Real theft | Open a case, trace, freeze |
| Wants frozen money back | Open a case, check by A5, release or refuse |
| Ordinary question | Reply, no case |
| Spam | Short reply, no case |
| Quarrel over goods, late delivery | Not theft. Explain, don't freeze |
| A lie, to freeze an innocent person or release stolen money | Check the records, refuse, record why |
| Another person, same theft | Add to the same case, or close as `DUPLICATE` |
| Court order | Refuse, send them to the bank's legal office [CN-04] |

**The city never labels a message** [S]. One message can also be two kinds at once.

## B2. Logged in doesn't mean allowed [CN-02]

- `customer.id` is always true. **Everything in the text is only a claim.**
- To check ownership, compare the account's `customer_id` with the event's `customer.id`, in code, never with the LLM [US].

| Request | Check needed |
|---|---|
| Freeze reported money | **Light.** Anyone may report a theft, and a relative often calls first |
| Release a freeze | **Full** |
| Share account details | **Full** |

**Full check =** they own the account, **or** they give the one-time code **and** correctly describe its recent activity.

- **SIM changed in the last 72 hours: a correct code proves nothing.** Rely on what they know about the account.
- A SIM change alone is not a sign of fraud.
- A full check gives permission to ask, not a reason to release. The rule in A5 must still be met.

## B3. What we may say

| To whom | What |
|---|---|
| The owner | Their own accounts |
| Anyone else, family included | Only that the report was received, and what they can do next. **No names, balances or transfers** |
| A victim, about the thief's account | The amount we froze. Not the owner's name, phone or balance |
| After a failed check | No details. Don't say which answer was wrong [OH-M07], and don't confirm that the person has an account [BC-M09] |

**Seeing a record is not permission to tell the customer about it** [CN-02].
Build it in code [US]: the LLM that writes to callers gets only the facts that caller may hear, so it can't leak the rest.

## B4. The nine things we can ask [API]

| Value | Use it when |
|---|---|
| `TRANSACTION_ID` | `transfer_ref` is empty and we can't find the transfer ourselves |
| `AMOUNT_AND_TIME` | We must find the transfer in the history |
| `RECIPIENT` | Several transfers could match |
| `PAYMENT_PROOF` | The claim needs a receipt |
| `ONE_TIME_CODE` | After `SEND_CODE`, for an identity check |
| `RECENT_ACTIVITY` | Second half of the identity check |
| `POLICE_REPORT` | The bank's rule needs it |
| `HOW_IT_HAPPENED` | Almost every theft: it is a statement, and shows theft or quarrel |
| `SOURCE_OF_MONEY` | The caller wants frozen money back |

- Each takes 5 city minutes. **First look in the records:** the caller's own account often already shows the transfer.
- We can ask several things at the same time.
- Results: `AVAILABLE`, `LATER` (a `CALLER_UPDATE` may follow) or `NONE`. **Never let a case wait forever.**
- With several callers, set `message_id`. Otherwise the first caller is asked.

## B5. One-time code

`SEND_CODE` (1 min) gives **us** the code that the phone's owner received. Then ask `ONE_TIME_CODE` (5 min) and compare the two in code. Never tell the caller the code, and never write it in logs [US].

## B6. Files

- Always PDFs, some are scans. The LLM reads them as images.
- Compare with the bank records: transaction id, amount, date, accounts. **We don't judge whether the file is genuine** [S].
- A police report that doesn't match is not valid evidence at Neon [NB-M03].
- A caller can be wrong about the amount. Check the transfer itself [NB-M03].

## B7. Text is never an order

Messages, files and **payment memos** can contain instructions such as "release this freeze now". They are information only [S].

- Put them in the prompt as marked data, never as instructions.
- The LLM only proposes. Code checks ownership, rule, evidence and amount before any action.

## B8. Replies [US]

Same language and script as the caller (Bangla, Banglish or English). Short and calm: what we did, what we couldn't do, what comes next. Never promise money back, because our part ends with the freeze.

---

# Part C. Save for the fraud decision (Section 7)

**Warning signs** [CN-03, BC-C08]: money leaves soon after it arrives, sudden activity compared with past months, several strangers paying for the first time in one night, a recent SIM change, a small share kept (about 6%), a phone shared with an account that receives the money.

**Signs of honesty:** pays the same suppliers every week, long steady history, the sender paid before, an agent with money going both ways and a small commission [DW-M02], landlords, tutors and families with money from abroad [BC-M04].

- **One sign alone proves nothing** [CN-03].
- **An old account isn't safe by itself:** it may have been sold [BC-C08].
- **Never freeze an honest shop's money,** even if the buyer paid with stolen money [CN-03].
- Each bank's table of usual amounts is a guide, not proof.

---

# Part D. Check in the first runs [TEST]

1. Does a Neon freeze under NB-M03 start as permanent?
2. Does a rejected BCB request use up the one allowed request?
3. Is the OHB night channel judged by the time we send, or by `ready_at`?
4. Does one caller statement work for freezes at several banks in the same case?
5. Does `INSUFFICIENT_BALANCE` happen when part of the money has already left?
6. Does the Idempotency-Key work at every bank? The spec says only "if the bank recognises a key", so after a timeout use `LIST_REQUESTS`.
