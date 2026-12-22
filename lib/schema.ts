// Контракт API: общий для сервера и клиента. Секретов здесь быть не должно.
import { z } from "zod";

export const MAX_TRANSCRIPT_LENGTH = 30_000;

// Пустой и слишком длинный текст роут проверяет отдельно: у них свои коды ошибок.
export const summarizeRequestSchema = z.object({
  transcript: z.string(),
});

// Модель может написать "" вместо null: схема это пропускает, а lib/llm/summarize.ts приводит к null.
export const taskSchema = z.object({
  title: z.string().trim().min(1),
  assignee: z.string().trim().nullable(),
  deadline: z.string().trim().nullable(),
});

export const meetingSummarySchema = z.object({
  summary: z.string().trim().min(1),
  tasks: z.array(taskSchema),
});

export const apiErrorCodeSchema = z.enum([
  "invalid_request",
  "empty_transcript",
  "transcript_too_long",
  "rate_limited",
  "llm_failed",
  "llm_timeout",
  "internal",
]);

export const apiErrorSchema = z.object({
  error: z.object({
    code: apiErrorCodeSchema,
    message: z.string(),
  }),
});

export type Task = z.infer<typeof taskSchema>;
export type MeetingSummary = z.infer<typeof meetingSummarySchema>;
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
