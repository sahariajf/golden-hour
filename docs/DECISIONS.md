# Decisions, and the limits of our design

## The problem as we understand it

This is not a chatbot, and not only a fraud detector. It is a race in which **every action needs a reason and proof**. Both mistakes hurt: too slow, and the money is gone; too eager, and an innocent family can't pay a hospital.

## What we chose, and what we rejected

| We chose | We rejected | Why |
|---|---|---|
| AI judges, code acts | An AI agent that calls everything itself | Slower and more expensive, and a clever message could trick it into acting |
| | Only fixed rules | They can't understand people's stories |
| No trained model | Training our own | We have no labelled cases, and an officer must be able to read the reason |
| Three separate questions: is it a theft, where is the money, who is involved | One fraud score | A score explains nothing. The second question needs no AI at all |
| Facts calculated by code | Letting the AI read raw payment lists | Exact, fast and free, and the AI never has to add up |
| Bank rules as data, read once | Searching the documents for each freeze | Search finds what looks similar, such as an urgent directive from an office that has no authority. Here code picks the valid rule, the same one every time |
| Sonnet reads messages | The cheaper Haiku | We tested three Banglish messages, three times each. Haiku read "ami chatro porai" (I teach students) as "I am a student" every time. Such a mistake can keep honest pay frozen |
| Opus only judges | Opus for everything | Money is spent where a mistake is expensive |
| PostgreSQL also as the job queue | Redis | An event and its job are saved together. A crash can't keep one and lose the other |
| SQL | An ORM | The queue, locks and lists need PostgreSQL features. The price: a wrong column name shows only when the query runs |
| One backend process | Many services | Small load, few hours, simple restart |
| Cases with a freeze stay open until near the end | Closing at once | A bank can change its rule, and a closed case can't confirm a freeze again |

## How sure we must be

| We are | We do |
|---|---|
| Sure, or most signs agree | Freeze only the stolen amount. A freeze can be undone, lost cash can't |
| Unsure | Watch the account and ask the caller, then decide again |
| The records show an honest reason | Don't freeze, and write down why |

One sign alone proves nothing. Neither the age of an account nor the fact that the money is still there counts as a sign.

## What practice taught us

| We saw | We changed |
|---|---|
| We waited because "the money is still there", and lost 35,000 Tk | That is no sign of honesty. The same case is now saved |
| Two steps ran at the same moment, and 2,802 Tk too much was frozen | Results wait in the lane of their case, and there is a hard limit: never more than was stolen |
| A case closed in the second a police report arrived | A case can't close while something new is waiting |
| A document promised 30 minutes for a freeze, the bank gave 20 | We learn the real time from the bank |
| A shop payment of 720 Tk looked like stolen money moving on | Small ordinary payments are left out |

## Limits we know

- **One server.** While it is down, nothing is frozen. Afterwards it catches up. For several backends, the queue would need row locks.
- **"Stolen money leaves first" is an assumption.** It keeps the trail clear, but it isn't a fact.
- **How sure the AI says it is has not been measured.** We checked its decisions by hand on practice cases only.
- **A very good liar with fitting records can still fool us.** Quick release and officer corrections limit the harm.
- **An officer's correction is trusted advice.** It can't break a bank rule, but a dishonest officer could influence decisions about their own bank.
- **At a bank that isn't connected** we see only tonight's payments, and can't watch an account.
- **A freeze of our own that turns out wrong after its case is closed** can only be lifted when its owner writes to us.

## What we would do next

1. Measure the decisions on many labelled cases, and set the limits from that.
2. Two backends with row locks, so that a restart costs no time.
3. Tell officers by message when a case needs them, and let them answer the AI's open questions.
