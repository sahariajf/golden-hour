// Made-up data, used only when NEXT_PUBLIC_FAKE=1. Delete this file before judging.
// Sign in as admin@example.test (admin) or neon@example.test (officer), with any password.
import { ApiError } from "./api";
import type { AdminBank, AdminOverview, BankDocument, BankId, CaseDetail, CaseSummary, Freeze, Me, Notice, Run, Step } from "./types";

const loadedAt = Date.now();
const base = { runLabel: "R-1", openedAt: "2027-01-01T23:10:00+06:00", updatedAt: "2027-01-01T23:16:00+06:00" };

const freezes: Freeze[] = [
  { id: "FZ-1", caseId: 1, accountId: "NB-4471", bank: "NEON", amount: 50000, kind: "TEMPORARY", status: "ACTIVE", minutesLeft: 8 },
  { id: "FZ-2", caseId: 1, accountId: "SK-8810", bank: "SKY", amount: 20000, kind: "PERMANENT", status: "ACTIVE", minutesLeft: null },
  { id: "FZ-3", caseId: 1, accountId: "OH-3302", bank: "OHB", amount: 10000, kind: "PERMANENT", status: "ACTIVE", minutesLeft: null },
  { id: "FZ-4", caseId: 3, accountId: "NB-7719", bank: "NEON", amount: 12000, kind: "PERMANENT", status: "RELEASED", minutesLeft: null },
];

const summaries: CaseSummary[] = [
  {
    ...base, id: 3, label: "K-3", title: "Owner asked to lift a freeze", kind: "RELEASE", state: "CLOSED", outcome: "RELEASED",
    urgent: null, confidence: "SURE", unsure: [], banks: ["NEON"], stolen: 0, frozen: 0, takenAsCash: 0, llmCostUsd: 0.006,
  },
  {
    ...base, id: 2, label: "K-2", title: "Goods not delivered, or a scam", kind: "THEFT", state: "WORKING", outcome: null,
    urgent: null, confidence: "UNSURE", unsure: ["The seller has few records"],
    banks: ["BCB", "NEON"], stolen: 40000, frozen: 0, takenAsCash: 0, llmCostUsd: 0.004,
  },
  {
    ...base, id: 1, label: "K-1", title: "Phone scam: the caller gave a code, and the money moved on", kind: "THEFT", state: "WAITING", outcome: null,
    urgent: "A temporary freeze ends soon", confidence: "PROBABLE", unsure: ["No police report yet", "The owner of SK-8810 may be honest"],
    banks: ["DOEL", "NEON", "SKY", "OHB"], stolen: 85000, frozen: 80000, takenAsCash: 5000, llmCostUsd: 0.012,
  },
];

const steps: Step[] = [
  step(1, "EVENT", "A customer of DOEL wrote that 85,000 was stolen", { evidence: ["TX-501"] }),
  step(2, "LOOK_UP", "Followed the money from TX-501", { result: "Three accounts, and 5,000 taken as cash" }),
  step(3, "DECISION", "Freeze 50,000 in NB-4471 for now", {
    reason: "The money arrived 3 minutes after the theft, and most of it had already left.",
    documents: ["NB-C14"], evidence: ["TR-1", "ST-1"], unsure: ["No police report yet"],
  }),
  step(4, "ACTION", "Asked NEON to freeze 50,000 in NB-4471", { result: "Accepted, temporary, FZ-1" }),
  step(5, "ERROR", "OHB did not answer the first request", { result: "Trying again" }),
];

for (let id = 4; id <= 14; id++) {
  const outcome = (["RECOVERED", "PARTIAL", "LOST", "REJECTED"] as const)[id % 4];
  const bank = (["BCB", "DOEL", "NEON", "OHB", "SKY"] as const)[id % 5];
  const frozen = outcome === "RECOVERED" ? id * 5000 : outcome === "PARTIAL" ? id * 3000 : 0;
  summaries.push({
    ...base, id, label: `K-${id}`, title: `Made-up closed case ${id}`, kind: "THEFT", state: "CLOSED", outcome,
    urgent: null, confidence: "SURE", unsure: [], banks: bank === "NEON" ? ["NEON"] : ["NEON", bank], stolen: id * 5000, frozen,
    takenAsCash: outcome === "PARTIAL" ? id * 2000 : outcome === "LOST" ? id * 4000 : 0, llmCostUsd: 0.003,
  });
  if (frozen) {
    freezes.push({ id: `FZ-${100 + id}`, caseId: id, accountId: `${bank}-${100 + id}`, bank, amount: frozen, kind: "PERMANENT", status: "ACTIVE", minutesLeft: null });
  }
}

/** One city minute is 9 seconds. */
const timed = (f: Freeze): Freeze =>
  f.minutesLeft === null ? f : { ...f, minutesLeft: Math.max(0, f.minutesLeft - Math.floor((Date.now() - loadedAt) / 9000)) };

function step(id: number, kind: Step["kind"], title: string, more: Partial<Step> = {}): Step {
  return {
    id, kind, title, cityTime: `2027-01-01T23:1${id}:00+06:00`, realTime: `2027-01-01T09:41:2${id}+06:00`,
    reason: null, result: null, documents: [], evidence: [], unsure: [], ...more,
  };
}

function detail(summary: CaseSummary, me: Me): CaseDetail {
  const empty = { steps: [], accounts: [], transfers: [], messages: [], linkedCases: [], freezes: freezes.filter((f) => f.caseId === summary.id).map(timed) };
  if (summary.id !== 1) return { ...summary, ...empty };
  const sees = (bank: BankId) => me.role === "ADMIN" || me.bank === bank;
  const account = (id: string, bank: BankId, owner: string, remaining: number, frozen: number, isVictim = false) => ({
    id, bank, owner: sees(bank) ? owner : null, remaining, frozen, isVictim,
  });
  const late = Date.now() - loadedAt > 12_000;
  return {
    ...summary, ...empty,
    steps: late ? [...steps, step(6, "RESULT", "The police report arrived", { evidence: ["PR-1"] })] : steps,
    accounts: [
      account("DW-1001", "DOEL", "রহিমা বেগম", 2400, 0, true),
      account("NB-4471", "NEON", "Kamal Hossain", 50000, 50000),
      account("SK-8810", "SKY", "Nadia Islam", 20000, 20000),
      account("OH-3302", "OHB", "Jamal Mia", 10000, 10000),
      { id: "CASH", bank: "CASH", owner: null, isVictim: false, remaining: 5000, frozen: 0 },
    ],
    transfers: [
      { ref: "TX-501", at: "2027-01-01T23:05:00+06:00", from: "DW-1001", to: "NB-4471", amount: 85000 },
      { ref: "TX-502", at: "2027-01-01T23:07:00+06:00", from: "NB-4471", to: "SK-8810", amount: 30000 },
      { ref: "TX-503", at: "2027-01-01T23:08:00+06:00", from: "NB-4471", to: "CASH", amount: 5000 },
      { ref: "TX-504", at: "2027-01-01T23:09:00+06:00", from: "SK-8810", to: "OH-3302", amount: 10000 },
    ],
    messages: [{
      id: "M-1", at: "2027-01-01T23:10:00+06:00", bank: "DOEL",
      customerName: sees("DOEL") ? "রহিমা বেগম" : null,
      text: sees("DOEL") ? "আমার account থেকে 85,000 টাকা চলে গেছে! একজন bank-এর লোক সেজে OTP নিয়েছে।" : null,
      summary: "The customer gave a code to a false bank caller and lost 85,000.",
    }],
    linkedCases: [{ id: 2, label: "K-2", reason: "The same account received money in both cases" }],
  };
}

const documents: BankDocument[] = [
  { id: "NB-C14", issuer: "NEON", title: "Temporary freezes", effective: "2026-06-01", inForce: true, hasPdf: false, body: "A temporary freeze lasts 30 minutes.\n\nIt needs a trace and the caller's statement." },
  { id: "NB-M03", issuer: "NEON", title: "Permanent freezes", effective: "2026-03-01", inForce: true, hasPdf: true, body: null },
  { id: "NB-C02", issuer: "NEON", title: "Freezes, old version", effective: "2024-01-10", inForce: false, hasPdf: false, body: "Replaced by NB-C14." },
];

interface Saved { banks: AdminBank[]; notices: Notice[] }

function load(): Saved {
  const saved = localStorage.getItem("fake");
  if (saved) return JSON.parse(saved) as Saved;
  return {
    banks: (["BCB", "DOEL", "NEON", "OHB", "SKY"] as const).map((id, i) => ({
      id, name: id, suspended: false,
      officers: id === "NEON"
        ? [
            { id: 10, name: "Test Officer", email: "neon@example.test", access: "ACTIVE" },
            { id: 11, name: "নতুন অফিসার", email: "new@example.test", access: "PENDING" },
          ]
        : [
            { id: 20 + i, name: "Test Officer", email: `${id.toLowerCase()}@example.test`, access: "ACTIVE" as const },
            ...(id === "SKY" ? [{ id: 12, name: "Second Officer", email: "second@example.test", access: "PENDING" as const }] : []),
          ],
    })),
    notices: [{ id: 1, title: "Eid opening hours", text: "Branches close at 2 pm.\nঈদের দিন বন্ধ।", updatedAt: base.openedAt }],
  };
}

const save = (data: Saved) => localStorage.setItem("fake", JSON.stringify(data));

function whoIs(email: string | null, { banks }: Saved): Me {
  if (email === "admin@example.test") return { id: 1, name: "Test Admin", email, role: "ADMIN", bank: null, access: "ACTIVE" };
  for (const bank of banks) {
    const officer = bank.officers.find((o) => o.email === email);
    if (!officer) continue;
    const access = officer.access === "ACTIVE" && bank.suspended ? "SUSPENDED" : officer.access;
    return { ...officer, role: "OFFICER", bank: bank.id, access };
  }
  throw new ApiError(401, "NOT_SIGNED_IN", "Email or password is wrong.");
}

export async function fakeResponse(fullPath: string, method: string, body: unknown): Promise<unknown> {
  await new Promise((done) => setTimeout(done, 150));
  const path = fullPath.split("?")[0];
  const input = (body ?? {}) as Record<string, string>;
  const data = load();

  if (path === "/auth/login" || path === "/auth/signup") {
    if (path === "/auth/signup") {
      data.banks.find((b) => b.id === input.bank)?.officers.push({ id: Date.now(), name: input.name, email: input.email, access: "PENDING" });
      save(data);
    }
    const me = whoIs(input.email, data);
    sessionStorage.setItem("fake-me", input.email);
    return me;
  }
  if (path === "/auth/logout") return sessionStorage.removeItem("fake-me");

  const me = whoIs(sessionStorage.getItem("fake-me"), data);
  if (path === "/auth/me") return me;
  if (me.access !== "ACTIVE") throw new ApiError(403, me.access, "No access.");

  const [, area, second, third, fourth] = path.split("/");
  const cases = summaries.filter((c) => me.role === "ADMIN" || (me.bank && c.banks.includes(me.bank)));

  if (area === "admin") {
    if (me.role !== "ADMIN") throw new ApiError(403, "FORBIDDEN", "Not allowed.");
    if (second === "overview") return overview();
    if (method === "GET") return { items: data.banks };
    for (const bank of data.banks) {
      if (bank.id === third) bank.suspended = fourth === "suspend";
      for (const officer of bank.officers) if (String(officer.id) === third) officer.access = "ACTIVE";
    }
    return save(data);
  }
  if (area === "notices") {
    if (method === "GET") return { items: data.notices };
    data.notices = data.notices.filter((n) => String(n.id) !== second);
    if (method !== "DELETE") {
      data.notices.unshift({ id: Number(second) || Date.now(), title: input.title, text: input.text, updatedAt: new Date().toISOString() });
    }
    return save(data);
  }
  if (area === "runs") return { items: [{ id: 1, label: "R-1", status: "RUNNING", startedAt: base.openedAt }] satisfies Run[] };
  if (area === "freezes") return { items: freezes.filter((f) => me.role === "ADMIN" || f.bank === me.bank).map(timed) };
  if (area === "cases" && !second) return { items: cases };
  if (area === "documents" && !second) return { items: documents.map((d) => ({ ...d, body: null })) };

  const found = area === "cases" ? cases.find((c) => String(c.id) === second) : documents.find((d) => d.id === second);
  if (!found) throw new ApiError(404, "NOT_FOUND", "Not found.");
  return "issuer" in found ? found : detail(found, me);
}

function overview(): AdminOverview {
  return {
    openCases: 2, closedCases: 12, llmCostUsd: 0.055,
    failures: [{ id: 1, at: base.updatedAt, what: "Freeze request to OHB", error: "No answer after 10 seconds", caseId: 1 }],
    activity: [
      { id: 2, at: base.updatedAt, title: "Asked NEON to freeze 50,000 in NB-4471", banks: ["NEON", "DOEL"], caseId: 1 },
      { id: 1, at: base.openedAt, title: "A customer of DOEL reported a theft", banks: ["DOEL"], caseId: 1 },
    ],
  };
}
