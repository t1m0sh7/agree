// Даты на экране. Все дни это строки YYYY-MM-DD: их можно сравнивать и считать без часовых поясов.
import type { Task } from "@/lib/schema";

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = [
  "января", "февраля", "марта", "апреля", "мая", "июня",
  "июля", "августа", "сентября", "октября", "ноября", "декабря",
];

/** Сегодня по часам пользователя. */
export function today(now = new Date()): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

/** Границы те же, что на сервере: они отсекают опечатки в годе. */
export const MIN_DAY = "2000-01-01";
export const MAX_DAY = "2099-12-31";
export const isMeetingDay = (day: string) => day >= MIN_DAY && day <= MAX_DAY;

/** «24 декабря»; если год не текущий, «24 декабря 2025». */
export function formatDay(day: string, now = today()): string {
  const [year, month, date] = day.split("-").map(Number);
  const text = `${date}\u00a0${MONTHS[month - 1]}`;
  return year === Number(now.slice(0, 4)) ? text : `${text}\u00a0${year}`;
}

/** Срок задачи: число, а если его не посчитать, слова со встречи. Срока нет: null. */
export function formatDue(task: Pick<Task, "deadline" | "dueDate">, now = today()): string | null {
  return task.dueDate ? `до\u00a0${formatDay(task.dueDate, now)}` : task.deadline || null;
}

export function isOverdue(day: string | null, now = today()): boolean {
  return day !== null && day < now;
}

/** С сегодняшнего дня до воскресенья включительно. */
export function isThisWeek(day: string | null, now = today()): boolean {
  if (day === null || day < now) return false;
  const start = new Date(now); // дату без времени JS читает как полночь UTC
  const daysToSunday = (7 - start.getUTCDay()) % 7;
  return day <= new Date(start.getTime() + daysToSunday * DAY_MS).toISOString().slice(0, 10);
}
