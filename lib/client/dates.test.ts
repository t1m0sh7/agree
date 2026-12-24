import { expect, it } from "vitest";
import { formatDay, formatDue, isOverdue, isThisWeek, today } from "./dates";

const NOW = "2026-12-24"; // четверг
const plain = (text: string | null) => text?.replaceAll("\u00a0", " ") ?? null;

it("сегодня берется по часам пользователя, а не по UTC", () => {
  expect(today(new Date(2026, 11, 24, 0, 5))).toBe(NOW);
  expect(today(new Date(2026, 11, 24, 23, 55))).toBe(NOW);
});

it("год виден, только если он другой", () => {
  expect(plain(formatDay("2026-12-04", NOW))).toBe("4 декабря");
  expect(plain(formatDay("2027-01-11", NOW))).toBe("11 января 2027");
});

it("срок: число, иначе слова со встречи, иначе ничего", () => {
  expect(plain(formatDue({ deadline: "завтра", dueDate: "2026-12-24" }, NOW))).toBe("до 24 декабря");
  expect(formatDue({ deadline: "после релиза", dueDate: null }, NOW)).toBe("после релиза");
  expect(formatDue({ deadline: null, dueDate: null }, NOW)).toBeNull();
});

it("срок сегодня еще не просрочен", () => {
  expect(isOverdue("2026-12-23", NOW)).toBe(true);
  expect(isOverdue(NOW, NOW)).toBe(false);
  expect(isOverdue(null, NOW)).toBe(false);
});

it.each([
  ["2026-12-23", false],
  ["2026-12-24", true],
  ["2026-12-27", true], // воскресенье
  ["2026-12-28", false],
  [null, false],
])("на этой неделе: %s", (day, expected) => expect(isThisWeek(day, NOW)).toBe(expected));

it("в воскресенье неделя кончается сегодня", () => {
  expect(isThisWeek("2026-12-27", "2026-12-27")).toBe(true);
  expect(isThisWeek("2026-12-28", "2026-12-27")).toBe(false);
});
