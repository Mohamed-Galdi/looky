import { z } from "zod";

// Zod schema for the AI response (spec §7.3). Free models occasionally emit the
// score as a string ("94") or wrap the JSON in markdown fences, so coercion here
// is intentional — the pipeline strips fences before parsing.
const aiScore = z
  .union([z.number(), z.string()])
  .transform((value) => {
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : -1;
  })
  .refine((n) => n >= 0 && n <= 100, {
    message: "ai_score must be an integer 0-100",
  });

export const aiResponseSchema = z.object({
  ai_score: aiScore,
  summary: z.string().trim().min(1),
  reasoning: z.string().trim().min(1),
  proposal: z.string().trim().min(1),
});

export type AiResponse = z.infer<typeof aiResponseSchema>;
