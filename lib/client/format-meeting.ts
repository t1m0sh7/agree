import { formatDay, formatDue } from "./dates";
import { liveTasks } from "./store/meeting";
import type { Meeting, StoredTask } from "./store/types";

export const NO_TASKS_MESSAGE = "На встрече не договорились о конкретных задачах";

/** Сообщение для чата: итог и задачи по людям, чтобы каждый сразу нашел свои. */
export function formatMeeting(meeting: Meeting): string {
  const tasks = liveTasks(meeting);
  const people = [...new Set(tasks.map(({ assignee }) => assignee || null))].filter((name) => name !== null);
  const blocks = people.map((name) => taskBlock(name, tasks.filter(({ assignee }) => assignee === name)));
  const nobody = tasks.filter(({ assignee }) => !assignee);
  if (nobody.length > 0) blocks.push(taskBlock("Пока без ответственного", nobody));

  return [
    `${meeting.title}, ${formatDay(meeting.date)}`,
    meeting.summary,
    ...(blocks.length > 0 ? blocks : [NO_TASKS_MESSAGE]),
    "Если что-то не так, поправьте",
  ]
    .join("\n\n")
    .replaceAll("\u00a0", " ");
}

function taskBlock(heading: string, tasks: StoredTask[]): string {
  return [`${heading}:`, ...tasks.map(taskLine)].join("\n");
}

function taskLine(task: StoredTask): string {
  const due = formatDue(task);
  return `- ${task.title}${due ? `, ${due}` : ""}${task.done ? " (сделано)" : ""}`;
}
