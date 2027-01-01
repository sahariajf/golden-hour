/**
 * Phone numbers in Bangladesh: 01712-345678, +880 1712 345678 or 01XXX-345678, also in Bangla digits.
 * The character before must not be a letter, a digit or "-", so that ids such as TX-0171234567 stay readable.
 */
const PHONE = /(?<![\p{L}\d০-৯-])(?:\+?(?:88|৮৮)[\s-]?)?[0০][\s-]?[1১][\dX০-৯]{3}[\s-]?[\dX০-৯]{3}[\s-]?[\dX০-৯]{3}(?![\d০-৯])/gu;

/** Takes phone numbers out of a text before it is written to a log or a record. */
export function hidePhones(text: string): string {
  return text.replace(PHONE, "(phone hidden)");
}
