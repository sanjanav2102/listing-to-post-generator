import { z } from "zod";

export const extractRequestSchema = z.object({
  urls: z.array(z.string()).min(3).max(4),
});

export type ExtractRequest = z.infer<typeof extractRequestSchema>;
