/** City Notice 2, section 4: for this long after a SIM change, a code doesn't prove who is calling. */
const SIM_CHANGE_HOURS = 72;
const BANGLA_ZERO = "০".codePointAt(0)!;

export interface IdentityCheck {
  /** The code that the registered phone received. */
  sentCode: string | undefined;
  /** What the caller wrote when we asked for the code. */
  codeAnswer: string | undefined;
  describedActivity: boolean;
  simChanged: string | null;
  now: Date;
}

/**
 * Why a caller who doesn't own the account fails the full check, or null if they pass so far.
 * Whether what they said about the account is true is decided later, with its records.
 */
export function failsIdentity({ sentCode, codeAnswer, describedActivity, simChanged, now }: IdentityCheck): string | null {
  if (!describedActivity) return "The caller could not describe what happened on the account.";
  const codeProvesNothing = simChanged !== null && now.getTime() - Date.parse(simChanged) < SIM_CHANGE_HOURS * 3_600_000;
  if (codeProvesNothing || saysCode(codeAnswer, sentCode)) return null;
  return "The caller could not give the right code.";
}

/** People write a code with Bangla digits, with spaces, or next to an account number. */
function saysCode(answer: string | undefined, code: string | undefined): boolean {
  if (!answer || !code) return false;
  const digits = answer.replace(/[০-৯]/g, (digit) => String(digit.codePointAt(0)! - BANGLA_ZERO));
  const together = digits.replace(/(?<=\d)[ -](?=\d)/g, "");
  return [digits, together].some((text) => text.match(/\d+/g)?.includes(code));
}
