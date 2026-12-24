import { expect, it, vi } from "vitest";
import { formatMeeting } from "./format-meeting";
import { plural } from "./plural";
import { createMeeting } from "./store/meeting";
import type { Meeting } from "./store/types";
import { countPeople, countRows, liveRows, matches, sortRows, trashRows } from "./tasks";

vi.mock("@/lib/supabase/enabled", () => ({ isSupabaseEnabled: false }));

const NOW = "2026-12-24";
const task = (title: string, assignee: string | null, dueDate: string | null, deadline: string | null = null) => ({
  title, assignee, dueDate, deadline, assignedBy: null, approach: null, quote: null,
});

function sample(): Meeting {
  const meeting = createMeeting(
    {
      title: "Планерка",
      summary: "Выпускаем в пятницу.",
      speakers: [],
      tasks: [
        task("Просроченная", "Аня", "2026-12-20"),
        task("Скоро", "Борис", "2026-12-25"),
        task("Ничья", null, null),
        task("После релиза", "Аня", null, "после релиза"),
        task("Сделанная", "Аня", "2026-12-20"),
        task("В корзине", "Олег", "2026-12-20"),
      ],
    },
    "текст",
    NOW,
  );
  meeting.tasks[4].done = true;
  meeting.tasks[5].deletedAt = "2026-12-24T10:00:00.000Z";
  return meeting;
}

const titles = (list: { task: { title: string } }[]) => list.map(({ task: { title } }) => title);

it("числа считают только открытые задачи и учитывают выбранного человека", () => {
  const rows = liveRows([sample()]);
  expect(countRows(rows, { person: null, period: "overdue" }, NOW)).toBe(1);
  expect(countRows(rows, { person: null, period: "week" }, NOW)).toBe(1);
  expect(countRows(rows, { person: null, period: "nobody" }, NOW)).toBe(1);
  expect(countRows(rows, { person: "Борис", period: "overdue" }, NOW)).toBe(0);
});

it("фильтр по человеку показывает и сделанные", () => {
  const rows = liveRows([sample()]).filter((row) => matches(row, { person: "Аня", period: null }, NOW));
  expect(titles(rows)).toEqual(["Просроченная", "После релиза", "Сделанная"]);
});

it("люди: число открытых задач, задачи из корзины не считаются", () => {
  expect(countPeople(liveRows([sample()]))).toEqual([{ name: "Аня", open: 2 }, { name: "Борис", open: 1 }]);
});

it("порядок: ближайшие сроки, без даты, сделанные; корзина отдельно", () => {
  const meeting = sample();
  const sorted = sortRows(liveRows([meeting]), new Set([meeting.tasks[4].id]));
  expect(titles(sorted)).toEqual(["Просроченная", "Скоро", "Ничья", "После релиза", "Сделанная"]);
  expect(titles(trashRows([meeting]))).toEqual(["В корзине"]);
});

it("сообщение по людям, без выдуманных сроков и задач из корзины", () => {
  const year = new Date().getFullYear();
  const meeting = { ...sample(), date: `${year}-12-24` };
  meeting.tasks[0].dueDate = `${year}-12-20`;
  meeting.tasks[1].dueDate = `${year}-12-25`;
  meeting.tasks[4].dueDate = null;
  expect(formatMeeting(meeting)).toBe(`Планерка, 24 декабря

Выпускаем в пятницу.

Аня:
- Просроченная, до 20 декабря
- После релиза, после релиза
- Сделанная (сделано)

Борис:
- Скоро, до 25 декабря

Пока без ответственного:
- Ничья

Если что-то не так, поправьте`);
});

it("встреча без задач: так и пишем", () => {
  expect(formatMeeting({ ...sample(), tasks: [] })).toContain("На встрече не договорились о конкретных задачах");
});

it.each([[1, "1 задача"], [3, "3 задачи"], [5, "5 задач"], [11, "11 задач"], [22, "22 задачи"], [112, "112 задач"]])(
  "%i",
  (count, text) => expect(plural(count, "задача", "задачи", "задач")).toBe(text),
);
