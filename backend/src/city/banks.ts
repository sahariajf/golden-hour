import type { BankId } from "./types.ts";

export const BANK_IDS = ["BCB", "DOEL", "NEON", "OHB", "SKY"] as const satisfies readonly BankId[];

const BY_PREFIX: Record<string, BankId> = { BC: "BCB", DW: "DOEL", NB: "NEON", OH: "OHB", SK: "SKY" };

/** An account id starts with two letters that name its bank. "CASH" has none. */
export function bankOfAccount(accountId: string): BankId | undefined {
  return BY_PREFIX[accountId.split("-")[0] ?? ""];
}
