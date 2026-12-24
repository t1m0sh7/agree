// Контракт API: общий для сервера и клиента. Секретов здесь быть не должно.
import { z } from "zod";

export const MAX_TRANSCRIPT_LENGTH = 100_000;

// Пустой и слишком длинный текст роут проверяет отдельно: у них свои коды ошибок.
export const summarizeRequestSchema = z.object({
  transcript: z.string(),
  // Настоящая дата YYYY-MM-DD. Границы отсекают опечатки в годе.
  meetingDate: z.iso
    .date()
    .refine((date) => date >= "2000-01-01" && date <= "2099-12-31")
    .optional(),
});

// Модель может написать "" вместо null: схема это пропускает, а lib/llm/summarize.ts приводит к null.
export const taskSchema = z.object({
  title: z.string().trim().min(1),
  assignee: z.string().trim().nullable(),
  deadline: z.string().trim().nullable(),
  assignedBy: z.string().trim().max(100).nullable(), // кто поручил; null, если вызвался сам
  approach: z.string().trim().max(500).nullable(), // как исполнитель обещал это сделать
  dueDate: z.iso.date().nullable(), // считает lib/deadline.ts, не модель; null, если уверенно посчитать нельзя
  quote: z.string().trim().nullable(), // дословный фрагмент расшифровки, где договорились о задаче
});

export const speakerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  gender: z.enum(["male", "female"]).nullable(), // null: по речи не понять
});

export const meetingSummarySchema = z.object({
  title: z.string().trim().min(1), // название встречи из 2-5 слов
  summary: z.string().trim().min(1),
  // Стоит перед задачами: модель сначала определяет имена, потом ссылается на них в задачах.
  speakers: z.array(speakerSchema).max(100),
  tasks: z.array(taskSchema),
});

export const apiErrorCodeSchema = z.enum([
  "invalid_request",
  "invalid_meeting_date",
  "empty_transcript",
  "transcript_too_long",
  "rate_limited",
  "guest_limit",
  "user_limit",
  "service_limit",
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
export type Speaker = z.infer<typeof speakerSchema>;
export type MeetingSummary = z.infer<typeof meetingSummarySchema>;
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
