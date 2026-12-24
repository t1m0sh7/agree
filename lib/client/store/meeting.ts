import type { MeetingSummary, Task } from "@/lib/schema";
import type { Meeting, StoredTask, TaskChanges } from "./types";

/** Встреча из ответа сервера. Дата встречи: YYYY-MM-DD. */
export function createMeeting(
  result: MeetingSummary,
  transcript: string,
  date: string,
): Meeting {
  return {
    id: crypto.randomUUID(),
    title: result.title,
    date,
    createdAt: new Date().toISOString(),
    transcript,
    summary: result.summary,
    speakers: result.speakers,
    tasks: result.tasks.map(createTask),
    teamId: null,
  };
}

export const createTask = (task: Task): StoredTask => ({
  ...task,
  id: crypto.randomUUID(),
  done: false,
  deletedAt: null,
});

/** Что изменили в форме. Срок словами и числом это одно целое: уходят только вместе. */
export function changedFields(before: Task, after: Task): TaskChanges {
  const changes: TaskChanges = {};
  if (after.title !== before.title) changes.title = after.title;
  if (after.assignee !== before.assignee) changes.assignee = after.assignee;
  if (after.approach !== before.approach) changes.approach = after.approach;
  if (after.dueDate !== before.dueDate || after.deadline !== before.deadline) {
    changes.dueDate = after.dueDate;
    changes.deadline = after.deadline;
  }
  return changes;
}

export const liveTasks = ({ tasks }: Meeting) => tasks.filter((task) => task.deletedAt === null);

/** Договорились: известно и кто делает, и к какому сроку. */
export const isAgreed = (task: Task) =>
  Boolean(task.assignee) && Boolean(task.dueDate || task.deadline);
