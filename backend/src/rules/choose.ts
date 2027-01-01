import { BANK_IDS } from "../city/banks.ts";
import type { EvidenceKind, ReadDocument, Rule } from "./types.ts";

/** City Notice 1: only the five banks and the City Banking Office can issue rules. */
const CITY_OFFICE = "CITY";

export const isTrustedIssuer = (issuer: string): boolean => issuer === CITY_OFFICE || (BANK_IDS as readonly string[]).includes(issuer);

/** Does this document count on this day? A document that replaces another one ends it on its own first day. */
export function isInForce(document: ReadDocument, all: ReadDocument[], day: string, withdrawn: ReadonlySet<string>): boolean {
  return isTrustedIssuer(document.issuer) && document.effective <= day && !withdrawn.has(document.id) && !all.some((other) => other.replaces === document.id && other.effective <= day);
}

export interface RuleInForce {
  rule: Rule;
  documentId: string;
}

/**
 * The rules of one bank for one action on one day, best first (City Notice 1):
 * only the bank itself or the city office, already in force, not withdrawn and not replaced.
 * A circular wins over a manual, and then the later date wins.
 */
export function rulesInForce(documents: ReadDocument[], bank: string, action: Rule["action"], day: string, withdrawn: ReadonlySet<string>): RuleInForce[] {
  const valid = validDocuments(documents, bank, day, withdrawn);
  return valid
    .filter((document) => !isEnded(document.id, action, valid))
    .flatMap((document) => document.reading.rules.filter((rule) => rule.action === action).map((rule) => ({ rule, document })))
    .sort((a, b) => Number(isCircular(b.document)) - Number(isCircular(a.document)) || b.document.effective.localeCompare(a.document.effective))
    .map(({ rule, document }) => ({ rule, documentId: document.id }));
}

/**
 * Is the AI still reading a document that counts for this bank? A bank can replace a document during a run,
 * and until the new one is read we don't know the bank's rule.
 */
export const isBeingRead = (issuersBeingRead: ReadonlySet<string>, bank: string): boolean => issuersBeingRead.has(bank) || issuersBeingRead.has(CITY_OFFICE);

/** The channel a request needs at this time of day, such as NIGHT, or undefined. */
export function channelAt(documents: ReadDocument[], bank: string, day: string, time: string, withdrawn: ReadonlySet<string>): string | undefined {
  for (const document of validDocuments(documents, bank, day, withdrawn)) {
    const night = document.reading.night_channel;
    if (night && isBetween(time, night.from, night.to)) return night.channel;
  }
  return undefined;
}

/** What a rule asks for at this amount, and we don't have. */
export function missingEvidence(rule: Rule, amount: number, have: ReadonlySet<EvidenceKind>): EvidenceKind[] {
  return neededEvidence(rule, amount).filter((kind) => !have.has(kind));
}

export function neededEvidence(rule: Rule, amount: number): EvidenceKind[] {
  return rule.evidence.filter((item) => item.above_amount === null || amount > item.above_amount).map((item) => item.kind);
}

function validDocuments(documents: ReadDocument[], bank: string, day: string, withdrawn: ReadonlySet<string>): ReadDocument[] {
  return documents.filter(
    (document) => (document.issuer === bank || document.issuer === CITY_OFFICE) && document.effective <= day && !withdrawn.has(document.id),
  );
}

function isEnded(documentId: string, action: Rule["action"], valid: ReadDocument[]): boolean {
  return valid.some(
    (other) =>
      other.id !== documentId &&
      (other.replaces === documentId ||
        other.reading.ends_rules_of.some((ended) => ended.document === documentId && (ended.actions.length === 0 || ended.actions.includes(action)))),
  );
}

function isCircular(document: ReadDocument): boolean {
  return /circular|সার্কুলার/i.test(document.title) || /-C\d+$/.test(document.id);
}

/** Works over midnight too, such as 23:30 to 06:00. */
function isBetween(time: string, from: string, to: string): boolean {
  return from <= to ? time >= from && time < to : time >= from || time < to;
}
