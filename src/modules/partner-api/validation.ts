import { z } from "zod";
import { cardNumberSchema, emailSchema } from "@/lib/validation";

export const partnerPurchaseInputSchema = z.object({
  buyerEmail: emailSchema,
  cardNumber: cardNumberSchema,
}).strict();
