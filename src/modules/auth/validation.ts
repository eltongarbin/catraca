import { z } from "zod";
import { emailSchema } from "@/lib/validation";

export const registerSchema = z.object({
  displayName: z.string().trim().min(1).max(100),
  email: emailSchema,
  password: z.string().min(8).max(200),
}).strict();

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
}).strict();
