import { z } from "zod";

const schema = z.object({
  PORT: z.coerce.number().default(9000),
  DATABASE_URL: z.string().min(1),
  CITY_URL: z.url().transform((url) => url.replace(/\/+$/, "")),
  CITY_KEY: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().optional(),
  /** Our own event API, as the Test Runner reaches it. With it, the admin can start practice runs. Leave it out on the Evaluator. */
  EVENTS_URL: z.preprocess((value) => value || undefined, z.url().optional()),
  /** The first admin of the portal. Created at the start if it doesn't exist. */
  ADMIN_EMAIL: z.email().optional(),
  ADMIN_PASSWORD: z.string().min(10).optional(),
});

export const config = schema.parse(process.env);
