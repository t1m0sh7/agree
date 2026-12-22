import type { MeetingSummary, Task } from "@/lib/schema";

export const NO_TASKS_MESSAGE = "На встрече не договорились о конкретных задачах";

/** Обычный текст для буфера обмена: его можно вставить в чат или письмо. */
export function formatSummary({ summary, tasks }: MeetingSummary): string {
  const taskLines = tasks.length > 0 ? tasks.map(formatTask).join("\n") : NO_TASKS_MESSAGE;
  return `Резюме встречи\n${summary}\n\nЗадачи\n${taskLines}`;
}

function formatTask({ title, assignee, deadline }: Task): string {
  const details = [
    assignee ? `ответственный: ${assignee}` : null,
    deadline ? `срок: ${deadline}` : null,
  ].filter(Boolean);
  return details.length > 0 ? `- ${title} (${details.join(", ")})` : `- ${title}`;
}
