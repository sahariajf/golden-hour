# How a run works (Section 4)

Sources: **[S]** problem statement, **[API]** Test Runner API spec, **[US]** our own design decision, not a rule.
If this file and the API disagree, believe the API.

```
Byte City  -- events: messages, results -->  Our backend  <-- our data -->  Our front end
           <-- calls: look up, act, close --  (our LLM)                     (admin panel, bank portal)
```

## 1. The six steps

| # | What happens | What our backend must do |
|---|---|---|
| 1 | **Start.** We press Start. On the Evaluator, an organizer does [S] | Be online and ready. We can't start judged runs |
| 2 | **Banks connect.** Each connected bank sends a `BANK_JOINED` event with a token [S] | Answer `200`, then send the token back: `POST /v1/runs/{run}/banks/{bank}/connect`. **The clock starts only when every bank that sent a token is connected** |
| 3 | **Messages arrive** as events on our one URL [S] | Save the event, answer `200` at once, work afterwards |
| 4 | **We work.** Look up, open cases, act [S] | The result of an action comes **later**, as an `ACTION_RESULT` event |
| 5 | **We close each case** with an outcome, a message to the caller, a report to the bank [S] and evidence ids [API] | If a message needs no case, just reply to it |
| 6 | **The run ends** at a fixed time [S] | Our records must stay. After `RUN_ENDED` we can read the run, but not act in it [API] |

## 2. The clock never waits

- 1 city minute = **9 real seconds** in judging. A run is a little over an hour in the city, about **11 real minutes** [S].
- `RUN_STARTED` gives `starts_at`, `ends_at` and `seconds_per_minute`. Read the speed from there, never hard-code 9 [API + US].
- Money keeps moving while we think [S].
- Nobody can see the future: a transfer appears only when it happens [S]. So an account that looks quiet now can move money a minute later. Watch it, or look again.

### How long each action takes [API]

| Action | What it does | City min | Real time at 9 s |
|---|---|---:|---:|
| `WATCH_ACCOUNT` | Hear about transfers on an account, for 5 to 30 minutes | 1 | 9 s |
| `SEND_CODE` | One-time code to the account's registered phone | 1 | 9 s |
| `LIST_REQUESTS` | Freeze requests the banks received in this case | 1 | 9 s |
| `RELEASE_FREEZE` | Lift a freeze | 2 | 18 s |
| `CONFIRM_FREEZE` | Make a temporary freeze permanent | 3 | 27 s |
| `ASK_CALLER` | Ask the caller for one of nine fixed things | 5 | 45 s |
| `REQUEST_FREEZE` | Ask a bank to freeze an amount | usually 6 | 54 s |
| `ESCALATE` | Get approval for a large freeze | 8 | 72 s |

`ready_at` in the answer is the exact time. Look-ups are answered at once and take no city time. So does a reply.

### What a chain costs, without our own thinking time

| Chain | City min | Real time at 9 s |
|---|---:|---:|
| Freeze | 6 | 54 s |
| Temporary freeze, then confirm | 9 | 81 s |
| Ask the caller, then freeze | 11 | 99 s |
| Get approval, then freeze | 14 | 126 s |

Every 9 seconds our LLM spends is one more city minute for the crew.

## 3. What we can do [S]

| Kind | What it covers |
|---|---|
| **Look up** (at once) | One transfer, one account, an account's transfers. Plain records: they never say which money is stolen |
| **Ask** | Ask a caller for something, or send a one-time code |
| **Watch** | Be told about every transfer on one account for a while |
| **Freeze** | Request a freeze, confirm a temporary one, or release one |
| **Get approval** | For a large freeze, where the bank's rules need it |

There is no limit on the number of actions [S], but there is a **speed limit: 10 requests a second for each run** (`SLOW_DOWN`) [API].

## 4. The ten events we can receive [API]

Every event has `run_id`, `n` (its number in the run), `kind` and `at`.

| Event | Meaning | What we do |
|---|---|---|
| `CONNECTION_CHECK` | Test of our URL, outside any run (`R-0`) | Just answer `200` |
| `BANK_JOINED` | A bank's token, for this run only | Send it back |
| `RUN_STARTED` | The clock runs | Save the end time and the speed |
| `MESSAGE` | A customer wrote | Understand it, then reply or open a case |
| `ACTION_RESULT` | An action finished | Continue that case |
| `CALLER_UPDATE` | A caller sends something later, such as a police report | Add the evidence, continue the case |
| `TRANSFER_SEEN` | A transfer on an account we watch | Follow the money |
| `FREEZE_LAPSED` | A temporary freeze ended without being confirmed | Decide whether to freeze again |
| `RULE_CHANGE` | A bank replaced a document, in this run only | Re-read the rule, confirm the freezes listed in `freezes_under_review` |
| `RUN_ENDED` | The run is over | Stop acting, keep all records |

## 5. Easy mistakes

1. **Working before answering `200`.** The limit is 5 seconds. Without a `200`, the same event comes again every 5 seconds [API].
2. **Handling an event twice.** Make **our own run id** + `n` unique in the database, not the city's `run_id` + `n`. A new container starts from `R-1` again, so its first events would look like duplicates and be dropped. New bank tokens under an old `run_id` mean it is a new run [US].
3. **Not returning every token.** The clock never starts, and calls fail with `RUN_NOT_STARTED` [API].
4. **Assuming which banks are connected.** It can differ in each run. Only `BANK_JOINED` tells us.
5. **Waiting for an action's result in the same request.** It comes later as an event.
6. **Closing a case too early.** Closing is final: later actions fail with `CASE_CLOSED`, and a temporary freeze still ends if nobody confirmed it [API].
7. **Leaving freezes unfinished.** One that is still temporary or under review when the run ends doesn't count [API].
8. **Starting too late.** Before each action, check that it can finish before `ends_at` [US].
9. **Mixing runs.** Two can be active at once, and a new server starts again from `R-1` [S]. Keep our own unique id for each run, not just `R-1` [US].
10. **Losing our place after a restart.** Call `GET /v1/runs/{run}/inbox?after=<last n>` to get the events we missed [API].

## 6. The loop we build [US]

```
event arrives -> check the key -> save event + job in one transaction -> answer 200
worker        -> take a job -> look up -> decide -> start an action -> save the step and why
action result -> new event -> new job -> continue the same case
timer         -> confirm freezes before they lapse, close cases before the run ends
restart       -> read the inbox after the last saved n -> continue unfinished jobs
```
