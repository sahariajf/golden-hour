# Front-end guide: Golden Hour

For the front-end teammate. It is based on your plan, changed to fit our backend and the judges' list.
Open **[frontend-preview.html](frontend-preview.html)** in a browser first: it shows the finished look of the sign-in page and a case, and you may copy its CSS and SVG.

**Work only inside `frontend/`.** The backend team doesn't touch it.

---

## 0. What changed from the first plan, and why

| First plan | Now | Why |
|---|---|---|
| Status: open, investigating, frozen, refused... | `state` + `outcome` + `confidence` | The city has fixed outcomes, and "frozen" belongs to money, not to a case |
| Approve a bank | Approve each **officer**, suspend a **bank** | Otherwise a second person could sign up for an approved bank and get in at once |
| `unsure: string` | A list, shown in its own colour | "Honesty when unsure" is part of the 30-mark area |
| Cost for the admin only | Cost on every case, for both | The task says a person must see it for each case |
| No failures or activity | Both on the admin page | The judges' list asks for "activity across all banks, and what failed" |
| Money trail as a simple row | A map with branches | Money splits. It is also an optional task (+2) |
| shadcn/ui | Our own small components | We need about eight, and setup costs time |

Good ideas that stay: your folders, the two-column case layout, polling, the rules, and demo accounts.

---

## 1. Setup (15 minutes)

```powershell
git clone https://github.com/sahariajf/golden-hour.git
cd golden-hour/frontend
npm install
npm install swr lucide-react
npm run dev
```

`swr` loads data and repeats it every 3 seconds. `lucide-react` has the icons. **Install nothing else:** all motion is CSS.

**Next.js 16 differs from older versions.** When unsure, read `frontend/node_modules/next/dist/docs/app/`. Tell your AI assistant to do the same. For example, `params` in a page is a Promise: `const { id } = await params`.

Add this to `nextConfig` in `next.config.ts`. Keep what is already there:

```ts
// On the server, Caddy sends /api to the backend. This does the same while we develop.
async rewrites() {
  return [{ source: "/api/:path*", destination: `${process.env.BACKEND_URL ?? "http://localhost:9000"}/api/:path*` }];
},
```

If you don't run the backend yourself, create `frontend/.env.local` with
`BACKEND_URL=https://golden-hour.167.71.192.92.sslip.io`.

**Always call `/api/...`, never a full address.** The sign-in cookie then works everywhere.

---

## 2. Design

### The idea
The **golden hour** is the time between a theft and the cash. So the product has two special colours: **gold means time is running**, and **ice blue means money is frozen**. Everything else stays calm, because officers read this page under pressure.

From the RM OMR sign-in page we take the two-part layout, the short opening animation and matching Bangla text. We don't copy its logo, pictures or texts.

### Colours, font, corners
Replace `src/app/globals.css` with:

```css
@import "tailwindcss";

@theme {
  --font-sans: var(--font-anek), system-ui, sans-serif;

  --color-dusk: #121b3a;          /* sidebar, sign-in picture */
  --color-dusk-raised: #1d2a55;   /* active menu item */
  --color-page: #f3f6fc;          /* page background */
  --color-surface: #ffffff;       /* panels */
  --color-line: #d9e0ee;          /* borders of panels and rows */
  --color-field: #8490ab;         /* borders of inputs */
  --color-ink: #17203a;           /* text */
  --color-muted: #55607a;         /* second text */

  --color-primary: #2450d0;       /* buttons, links */
  --color-primary-dark: #1b3da3;  /* button hover */
  --color-gold: #ffb938;          /* only on dark blue, never as text on white */

  --color-urgent: #855300;   --color-urgent-soft: #fff1cf;
  --color-frozen: #0a6580;   --color-frozen-soft: #ddf3f9;   --color-frozen-line: #2aa9cc;
  --color-lost: #b42f25;     --color-lost-soft: #fdeae7;
  --color-good: #1a6f45;     --color-good-soft: #e2f5ea;
  --color-unsure: #6339b5;   --color-unsure-soft: #efe9fc;

  --radius-control: 10px;
  --radius-panel: 16px;
  --radius-hero: 28px;

  --ease-out-soft: cubic-bezier(0.22, 1, 0.36, 1);
}

body { background: var(--color-page); color: var(--color-ink); }
h1, h2, h3 { text-wrap: balance; line-height: 1.2; }
:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
```

Use them as `bg-surface`, `text-muted`, `border-line`, `rounded-panel`.
Text colours were checked on their own soft background and pass the 4.5:1 reading standard. **Use each text colour only with its own soft colour or white.**

| Meaning | Colour | Use for |
|---|---|---|
| Time is running | urgent | A freeze about to end, a case that needs attention |
| Money is safe | frozen | Frozen amounts and active freezes |
| Money is gone | lost | Cash, failures, delete |
| Solved | good | `RECOVERED`, `RELEASED`, approved |
| Not sure | unsure | Doubts, `UNSURE` |

**Never use colour alone.** Every badge has a word.

### Font
**Anek Bangla** has Bangla and English in one family, so mixed messages look right. In `src/app/layout.tsx`:

```tsx
import { Anek_Bangla } from "next/font/google";

const anek = Anek_Bangla({ subsets: ["bengali", "latin"], variable: "--font-anek" });
// <html lang="en" className={anek.variable}> ... <body className="font-sans antialiased">
```

| Use | Size | Weight |
|---|---|---|
| Sign-in headline | 40 (30 on phones) | 700 |
| Page title | 28 | 700 |
| Panel title | 20 | 600 |
| Text, inputs, tables | 16 | 400, or 500 for labels |
| Badges, times, small notes | 14, never smaller | 400 to 600 |

Write in normal sentences. No ALL CAPS labels.

### Spacing
Only these steps: **4, 8, 12, 16, 24, 32, 48** (Tailwind `1 2 3 4 6 8 12`).

| Where | Space |
|---|---|
| Icon to its text, badge to badge | 8 |
| Label to input | 8 |
| Field to field | 20 to 24 |
| Inside a panel | 24 (16 on phones) |
| Panel to panel | 24 |
| Page edge | 32 (16 on phones) |
| Button and input height | 48 |
| Table row height | at least 56 |
| Sidebar width | 232 |
| Content width | at most 1240 |

Panels have a thin border and **no shadow**. Only dialogs have a shadow.

### Motion
Motion must **explain something**. Nothing moves forever.

| Where | What | Time |
|---|---|---|
| **Sign-in picture** (the one big moment) | Gold coin travels from victim to bank to bank, an ice-blue bar stops it before "Cash". Plays once | 2.5 s |
| Sign-in text | Logo, headline and text rise one after another | 500 ms, 80 ms apart |
| **Money map** | Lines draw in the order the money moved | 700 ms, 260 ms apart |
| **New step** arrives while you watch | Slides in with a soft gold background that fades | 600 ms |
| Case becomes urgent | Row background fades to gold once | 600 ms |
| Button press | Shrinks to 98% | 120 ms |
| Dialog | Fades and grows from 97% | 200 ms |
| Loading | Grey blocks in the shape of the content, no spinner | |

Don't animate: every panel on each page, counting numbers, hover on rows (only change the background).

Ready CSS for all of this is in the preview: `rise`, `draw`, `travel`, `snap`, `arrive`. Always add:

```css
@media (prefers-reduced-motion: reduce) {
  *, ::before, ::after { animation-duration: 1ms !important; animation-delay: 0ms !important; transition-duration: 1ms !important; }
}
```

**New steps:** don't animate the first load. Remember the step ids you have already shown, and animate only new ones.

---

## 3. Folders

```
frontend/src/
  app/
    layout.tsx  globals.css
    page.tsx                     sends people to the right area
    login/  signup/  pending/  suspended/
    admin/  layout.tsx  page.tsx  banks/  cases/  cases/[id]/
    bank/   layout.tsx  cases/  cases/[id]/  freezes/  notices/  documents/
  components/
    ui/        Button Field Badge Panel Dialog EmptyState ErrorState Skeleton
    Sidebar  CaseTable  MoneyMap  StepList  ReasonPanel  NoticeForm
  lib/
    api.ts  types.ts  labels.ts  format.ts  fake.ts
```

`/admin/cases/[id]` and `/bank/cases/[id]` use the **same components**.

---

## 4. Pages

| Page | Must show | Actions |
|---|---|---|
| `/login` | Email, password, show password | Sign in |
| `/signup` | Name, email, password, bank | Request access |
| `/pending` | "We are checking your request." Checks again every 5 seconds | Sign out |
| `/suspended` | "Access for your bank is paused." | Sign out |
| `/admin` | Open and closed cases, LLM cost, **what failed**, latest activity across banks | Open a case |
| `/admin/banks` | Five banks with their state, officers waiting | Approve officer, suspend bank, restore bank |
| `/admin/cases` | All cases with cost | Filter, open |
| `/bank/cases` | This bank's cases, **urgent, then unsure, then newest** | Filter, open |
| `/bank/cases/[id]` | See below | |
| `/bank/freezes` | Account, amount, kind, state, time left, case | Open case |
| `/bank/notices` | This bank's notices | Add, edit, remove |
| `/bank/documents` | Bank documents, with a badge for replaced ones | Read only |

### Case page, top to bottom
1. **Title, badges, cost.** What happened in one line.
2. **Money map.** Which bank, how much, what is frozen, what became cash.
3. Left: **steps**, newest first. Right: **why** (rule, evidence, how sure) and the **doubts box**.
4. Messages from the caller, and linked cases.

There is **no button to approve a freeze**. The AI handles every case without a click.

### Words on the page

| Code | Show |
|---|---|
| `WORKING` / `WAITING` / `CLOSED` | Working on it / Waiting for an answer / Closed |
| `RECOVERED` | All money frozen |
| `PARTIAL` | Part of the money frozen |
| `LOST` | Money could not be saved |
| `REJECTED` | No action needed |
| `DUPLICATE` | Already handled in another case |
| `RELEASED` / `RELEASE_REFUSED` | Freeze lifted / Freeze kept |
| `SURE` / `PROBABLE` / `UNSURE` | Sure / Probable / Unsure |

Empty list: say what will appear. "No cases yet. They appear here when a customer writes about stolen or frozen money."
Error: say what to do. "We can't reach the server. Trying again every 3 seconds."

---

## 5. Data shapes: `lib/types.ts`

Agreed with the backend. **If you need a change, tell us first.**

```ts
export type BankId = "BCB" | "DOEL" | "NEON" | "OHB" | "SKY";
export type Confidence = "SURE" | "PROBABLE" | "UNSURE";
export type Outcome = "RECOVERED" | "PARTIAL" | "LOST" | "REJECTED" | "DUPLICATE" | "RELEASED" | "RELEASE_REFUSED";

export interface Me {
  id: number;
  name: string;
  email: string;
  role: "ADMIN" | "OFFICER";
  bank: BankId | null;                 // null for the admin
  access: "PENDING" | "ACTIVE" | "SUSPENDED";
}

export interface CaseSummary {
  id: number;                          // use this in links
  label: string;                       // "K-4"
  runLabel: string;                    // "R-2"
  title: string;
  kind: "THEFT" | "RELEASE" | "OTHER";
  state: "WORKING" | "WAITING" | "CLOSED";
  outcome: Outcome | null;
  urgent: string | null;               // the reason, or null
  confidence: Confidence | null;
  unsure: string[];
  banks: BankId[];
  stolen: number;                      // whole Taka
  frozen: number;
  takenAsCash: number;
  llmCostUsd: number;
  openedAt: string;                    // city time
  updatedAt: string;
}

export interface Step {
  id: number;
  cityTime: string | null;
  realTime: string;
  kind: "EVENT" | "LOOK_UP" | "DECISION" | "ACTION" | "RESULT" | "ERROR";
  title: string;
  reason: string | null;
  result: string | null;
  documents: string[];
  evidence: string[];
  unsure: string[];
}

export interface MapAccount {
  id: string;                          // account id, or "CASH"
  bank: BankId | "CASH";
  owner: string | null;                // null if your bank may not see it
  isVictim: boolean;
  remaining: number;
  frozen: number;
}

export interface MapTransfer { ref: string; at: string; from: string; to: string; amount: number }

export interface CallerMessage {
  id: string;
  at: string;
  bank: BankId;
  customerName: string | null;         // null if your bank may not see it
  text: string | null;                 // null if your bank may not see it
  summary: string;
}

export interface CaseDetail extends CaseSummary {
  steps: Step[];
  accounts: MapAccount[];
  transfers: MapTransfer[];
  messages: CallerMessage[];
  freezes: Freeze[];
  linkedCases: { id: number; label: string; reason: string }[];
}

export interface Freeze {
  id: string;
  caseId: number | null;
  accountId: string;
  bank: BankId;
  amount: number;
  kind: "TEMPORARY" | "PERMANENT";
  status: "STARTING" | "ACTIVE" | "UNDER_REVIEW" | "LAPSED" | "RELEASED";
  minutesLeft: number | null;          // city minutes
}

export interface Notice { id: number; title: string; text: string; updatedAt: string }

export interface BankDocument {
  id: string; issuer: string; title: string; effective: string;
  inForce: boolean; hasPdf: boolean; body: string | null;
}

export interface AdminOverview {
  openCases: number;
  closedCases: number;
  llmCostUsd: number;
  failures: { id: number; at: string; what: string; error: string; caseId: number | null }[];
  activity: { id: number; at: string; title: string; banks: BankId[]; caseId: number | null }[];
}

export interface AdminBank {
  id: BankId;
  name: string;
  suspended: boolean;
  officers: { id: number; name: string; email: string; access: Me["access"] }[];
}

export interface Run { id: number; label: string; status: "JOINING" | "RUNNING" | "ENDED"; startedAt: string }
```

---

## 6. Portal API

Lists answer `{ "items": [...] }`. Errors answer `{ "error": "CODE", "message": "..." }`.

| Request | Who | Body | Answer |
|---|---|---|---|
| `POST /api/auth/signup` | all | `name, email, password, bank` | `Me` |
| `POST /api/auth/login` | all | `email, password` | `Me` |
| `POST /api/auth/logout` | all | | |
| `GET /api/auth/me` | all | | `Me`, or 401 |
| `GET /api/runs` | both | | list of `Run` |
| `GET /api/cases?run=` | both | | list of `CaseSummary` |
| `GET /api/cases/:id` | both | | `CaseDetail` |
| `GET /api/freezes?run=` | both | | list of `Freeze` |
| `GET /api/documents` | both | | list of `BankDocument`, without `body` |
| `GET /api/documents/:id` | both | | `BankDocument` |
| `GET /api/documents/:id/pdf` | both | | PDF |
| `GET /api/notices` | bank | | list of `Notice` |
| `POST /api/notices` | bank | `title, text` | `Notice` |
| `PUT /api/notices/:id` | bank | `title, text` | `Notice` |
| `DELETE /api/notices/:id` | bank | | |
| `GET /api/admin/overview?run=` | admin | | `AdminOverview` |
| `GET /api/admin/banks` | admin | | list of `AdminBank` |
| `POST /api/admin/officers/:id/approve` | admin | | |
| `POST /api/admin/banks/:bank/suspend` | admin | | |
| `POST /api/admin/banks/:bank/restore` | admin | | |

| Error | What the page does |
|---|---|
| 401 | Go to `/login` |
| 403 `PENDING` | Go to `/pending` |
| 403 `SUSPENDED` | Go to `/suspended` |
| 403 `FORBIDDEN`, 404 | "This page doesn't exist, or you can't see it." |

- No `run` in the request means the newest run. Put a small run menu above the case list: judges will look at one certain run.
- **The server decides who sees what.** It takes the bank from the sign-in cookie. The page never sends a bank id to get data.
- Some fields are `null` because this bank may not see them. Show "Hidden: belongs to another bank", not an empty space.

---

## 7. Steps

### Step 1. Base (until about 10:50)
- [ ] `globals.css`, font and `layout.tsx` from section 2
- [ ] `lib/types.ts` from section 5
- [ ] `lib/api.ts`: one function that calls `/api`, and throws an error with `status` and `code`
- [ ] `ui/`: Button, Field, Badge, Panel, Skeleton, EmptyState, ErrorState
- [ ] `lib/fake.ts`: three cases (one urgent, one unsure, one closed), used only when `NEXT_PUBLIC_FAKE=1`

### Step 2. Sign in (until about 11:20)
- [ ] `/login` with the animated picture from the preview
- [ ] `/signup`, `/pending`, `/suspended`
- [ ] `admin/layout.tsx` and `bank/layout.tsx`: call `/api/auth/me`, show the sidebar, send wrong people away
- [ ] Inputs: `type="email" autocomplete="username"`, and `autocomplete="current-password"` (sign-in) or `"new-password"` (sign-up). Allow pasting

### Step 3. Cases, the most important part (until 1:00)
- [ ] `CaseTable` and the case list, repeated every 3 seconds with SWR `refreshInterval: 3000`
- [ ] Case page: title, `StepList`, `ReasonPanel`, doubts box
- [ ] `MoneyMap`: columns by distance from the victim, line width by amount
- [ ] `/admin/cases` with the same table
- [ ] Connect to the real backend, push, and look at the deployed site

### Step 4. The rest (2:30 to 3:15)
- [ ] `/admin` and `/admin/banks`
- [ ] `/bank/notices`: add, edit, and remove after a confirm question (use `<dialog>`)
- [ ] `/bank/freezes`, `/bank/documents`

### Step 5. Finish (3:15 to 3:35)
- [ ] Remove `lib/fake.ts`. **Faked data on the judged site breaks the rules**
- [ ] Try it on a phone width, with the keyboard only, and with Bangla text
- [ ] Two browsers: suspend a bank in one, see it locked out in the other
- [ ] Nothing changes after 3:40

**If time is short,** leave out in this order: documents, freezes page, run menu. Never leave out: sign-in, bank approval, case page, notices, LLM cost.

---

## 8. Git

- Branch `frontend`, small commits, one-line messages.
- Before merging to `main`: `npm run lint` and `npm run build` must pass.
- **Each push to `main` goes live in about 3 minutes.** Check the site afterwards.
- No passwords or keys in the code.

## 9. Ready when

- [ ] An officer understands a case in 10 seconds: what happened, what is frozen, what is unsure
- [ ] Every list has loading, empty and error states
- [ ] A bank sees only its own cases, and nothing before approval
- [ ] A new notice changes the AI's next answer
- [ ] All data on the page comes from the backend

---

## 10. New in the API (all of section 6 is live)

`GET /api/cases/:id` also gives:

```ts
messageToCaller: string | null;   // our last letter to the customer. null while open, or if it belongs to another bank
reportToBank: string | null;      // our closing report
```

`GET /api/admin/overview` also gives `llmCostAllUsd` (all runs) and `llmCostPreparationUsd` (reading the bank documents once).

`GET /api/answers?run=` lists questions that we answered without a case:

```ts
interface Answer { id: string; at: string; bank: BankId; customerName: string; text: string; reply: string; kind: string; documents: string[]; llmCostUsd: number }
```

Please show the two letters on the case page, and the answers as a page or a tab beside the cases. Before submission, delete `lib/fake.ts` and `frontend/docs/`.

---

## 11. Officer corrections (bonus task, +2 marks)

An officer marks a decision as wrong and says why. In a later, similar case the AI uses it and shows it. The backend is ready.

`GET /api/cases/:id` now also gives:

```ts
type About = "THEFT" | "ACCOUNT" | "RELEASE";

decisions: { about: About; account: string | null; text: string }[];   // what this officer may mark as wrong. Empty for the admin
corrections: { id: number; about: About; account: string | null; weDecided: string; reason: string; by: string; bank: BankId; at: string }[];
usedCorrections: { id: number; bank: BankId; reason: string; how: string; fromCaseId: number; fromCaseLabel: string; fromRunLabel: string }[];
```

`POST /api/cases/:id/corrections` with `{ about, account?, reason }` answers the new `CaseDetail`. The reason needs at least 10 characters. Errors come as `{ error, message }`; show `message`.

On the case page, in the "Why" panel:

1. A button **"This decision is wrong"**, only if `decisions` is not empty. It opens a dialog:
   - choose one of `decisions` (show `text`)
   - a text field "Why is it wrong?" with the hint "Write what you know and we couldn't see. We will use it in similar cases."
   - button "Save correction"
2. **Corrections of this case:** `weDecided`, `reason`, `by`, time.
3. If `usedCorrections` is not empty, a clear box: "An officer's correction helped here", with `how`, `reason`, and a link to the case `fromCaseLabel` in run `fromRunLabel`.

An open case is looked at again at once after a correction, so new steps appear within seconds.
