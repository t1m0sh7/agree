// Задачи всех встреч одним списком: фильтры, счетчики, корзина.
import { isOverdue, isThisWeek, today } from "./dates";
import { plural } from "./plural";
import { deleteTasks, updateTask } from "./store/meetings";
import { notify } from "./store/notice";
import type { Meeting, StoredTask } from "./store/types";

export type TaskRow = { task: StoredTask; meeting: Meeting };
export type Period = "overdue" | "week" | "nobody";
export type Filter = { person: string | null; period: Period | null };

export const liveRows = (meetings: Meeting[]) =>
  rows(meetings).filter(({ task }) => task.deletedAt === null);

export const trashRows = (meetings: Meeting[]) =>
  rows(meetings)
    .filter(({ task }) => task.deletedAt !== null)
    .toSorted((a, b) => b.task.deletedAt!.localeCompare(a.task.deletedAt!));

const rows = (meetings: Meeting[]): TaskRow[] =>
  meetings.flatMap((meeting) => meeting.tasks.map((task) => ({ task, meeting })));

/** Ближайшие сроки сверху, без даты ниже, сделанные в конце. */
export function sortRows(list: TaskRow[], doneIds: ReadonlySet<string>): TaskRow[] {
  const order = ({ task }: TaskRow) => (doneIds.has(task.id) ? "2" : task.dueDate ? `0${task.dueDate}` : "1");
  return list.toSorted((a, b) => order(a).localeCompare(order(b)));
}

// Просрочка и ближайшие сроки касаются только того, что еще не сделано.
const PERIODS: Record<Period, (task: StoredTask, now: string) => boolean> = {
  overdue: (task, now) => !task.done && isOverdue(task.dueDate, now),
  week: (task, now) => !task.done && isThisWeek(task.dueDate, now),
  nobody: (task) => !task.done && !task.assignee,
};

export function matches({ task }: TaskRow, { person, period }: Filter, now = today()): boolean {
  return (person === null || task.assignee === person) && (period === null || PERIODS[period](task, now));
}

export const countRows = (list: TaskRow[], filter: Filter, now = today()) =>
  list.filter((row) => matches(row, filter, now)).length;

/** Все ответственные по алфавиту и сколько у каждого открытых задач. */
export function countPeople(list: TaskRow[]): { name: string; open: number }[] {
  const open = new Map<string, number>();
  for (const { task } of list) {
    if (task.assignee) open.set(task.assignee, (open.get(task.assignee) ?? 0) + (task.done ? 0 : 1));
  }
  return [...open]
    .map(([name, count]) => ({ name, open: count }))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

export const tasksText = (count: number) => plural(count, "задача", "задачи", "задач");

export function moveToTrash(list: TaskRow[]) {
  notify(`${tasksText(list.length)} в корзине`, () => {
    putBack(list);
    notify("Вернули на место");
  });
  const deletedAt = new Date().toISOString();
  for (const { task, meeting } of list) void updateTask(meeting.id, task.id, { deletedAt });
}

export function restoreFromTrash(list: TaskRow[]) {
  notify(`${tasksText(list.length)} снова в списке`);
  putBack(list);
}

function putBack(list: TaskRow[]) {
  for (const { task, meeting } of list) void updateTask(meeting.id, task.id, { deletedAt: null });
}

export function deleteForever(list: TaskRow[]) {
  notify(`Удалено навсегда: ${tasksText(list.length)}`);
  void deleteTasks(list.map(({ task }) => task.id));
}
