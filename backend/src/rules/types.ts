import { z } from "zod";

export const EVIDENCE_KINDS = ["TRACE", "ACCOUNT_CHECK", "CALLER_STATEMENT", "POLICE_REPORT", "APPROVAL"] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const ruleSchema = z.object({
  action: z.enum(["FREEZE", "CONFIRM", "RELEASE"]),
  freeze_kind: z.enum(["TEMPORARY", "PERMANENT"]).nullable().describe("For FREEZE only. PERMANENT unless the document calls it temporary"),
  evidence: z.array(
    z.object({
      kind: z.enum(EVIDENCE_KINDS),
      above_amount: z.number().nullable().describe("Needed only when the amount is higher than this. null if always needed"),
    }),
  ),
  max_per_request: z.number().nullable().describe("The most Taka in one request. null if there is no limit, or if more is possible with an approval"),
  one_request_per_account: z.boolean().describe("true only if the document refuses a second request on the same account"),
  duration_minutes: z.number().nullable(),
  cite: z.string().describe("The document id to give as the basis"),
  condition: z.string().describe("What must be true, in one or two English sentences"),
  quote: z.string().describe("The sentence of the document that this rule comes from"),
});
export type Rule = z.infer<typeof ruleSchema>;

export const documentReadingSchema = z.object({
  summary: z.string().describe("One English sentence that names the questions this document answers, with its topics"),
  rules: z.array(ruleSchema),
  night_channel: z
    .object({
      channel: z.string(),
      from: z.string().describe("HH:MM"),
      to: z.string().describe("HH:MM"),
    })
    .nullable()
    .describe("Only if freeze requests must use a special channel at certain hours"),
  ends_rules_of: z
    .array(z.object({ document: z.string(), actions: z.array(z.enum(["FREEZE", "CONFIRM", "RELEASE"])) }))
    .describe("Older documents, or parts of them, that this document says it replaces"),
  usual_activity: z
    .array(z.object({ account_type: z.string(), usual_received_in_a_month: z.string(), usual_largest_payment: z.string() }))
    .describe("The bank's table of ordinary activity, if it has one"),
});
export type DocumentReading = z.infer<typeof documentReadingSchema>;

export interface ReadDocument {
  id: string;
  issuer: string;
  title: string;
  effective: string;
  replaces: string | null;
  reading: DocumentReading;
}
