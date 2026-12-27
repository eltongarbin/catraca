import { z } from "zod";
import { cardNumberSchema, emailSchema } from "@/lib/validation";

export const purchaseInputSchema = z.object({
  participantName: z.string().trim().min(1).max(100),
  participantEmail: emailSchema,
  cardNumber: cardNumberSchema,
}).strict();

export const anonymousPurchaseInputSchema = z.object({
  participantEmail: emailSchema,
  cardNumber: cardNumberSchema,
}).strict();

export type ValidatedPurchaseInput = z.infer<typeof purchaseInputSchema>;
