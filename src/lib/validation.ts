import { z } from "zod";

export const emailSchema = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
export const cardNumberSchema = z.string().regex(/^\d{16}$/, "card_number_must_be_16_digits");
export const eventInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  startsAt: z.string().datetime({ offset: true }).refine((value) => Date.parse(value) > Date.now(), "event_must_be_in_future"),
  venue: z.string().trim().min(1).max(200),
  capacity: z.number().int().min(1).max(100_000),
  priceCents: z.number().int().positive().max(100_000_000),
}).strict();
