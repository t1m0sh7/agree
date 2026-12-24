// Счет дней для календаря. День это строка YYYY-MM-DD, считаем в UTC, чтобы часовой пояс не сдвинул дату.
const MONTHS = [
  "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
  "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
];

const toDay = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(day: string, count: number): string {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + count);
  return toDay(date);
}

/** 31 января плюс месяц это последнее число февраля, а не начало марта. */
export function addMonths(day: string, count: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const lastDate = new Date(Date.UTC(year, month + count, 0)).getUTCDate();
  return toDay(new Date(Date.UTC(year, month - 1 + count, Math.min(date, lastDate))));
}

/** Шесть недель с понедельника: высота календаря не прыгает от месяца к месяцу. */
export function monthDays(month: string): string[] {
  const first = `${month}-01`;
  const weekday = (new Date(first).getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, index) => addDays(first, index - weekday));
}

/** «Декабрь 2026» */
export const monthTitle = (month: string) =>
  `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

/** «24.12.2026» превращает в 2026-12-24. Неполная или несуществующая дата: null. */
export function parseDay(text: string): string | null {
  const parts = /^(\d{1,2})[./\s-](\d{1,2})[./\s-](\d{4})$/.exec(text.trim());
  if (!parts) return null;
  const [, date, month, year] = parts;
  const day = `${year}-${month.padStart(2, "0")}-${date.padStart(2, "0")}`;
  const parsed = new Date(day);
  return !Number.isNaN(parsed.getTime()) && toDay(parsed) === day ? day : null;
}
