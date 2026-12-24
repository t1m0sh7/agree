import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createLocalStore, LOCAL_KEY, NotPersistedError } from "./local";
import { createMeeting, createTask } from "./meeting";

const task = {
  title: "Подготовить макет", assignee: "Аня", deadline: null, dueDate: null,
  assignedBy: null, approach: null, quote: null,
};
const meeting = () =>
  createMeeting({ title: "Планерка", summary: "Итог", speakers: [], tasks: [task, task] }, "текст", "2026-12-24");

let saved: Map<string, string>;
let full = false;

beforeEach(() => {
  saved = new Map();
  full = false;
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem(key: string, value: string) {
      if (full) throw new DOMException("full", "QuotaExceededError");
      saved.set(key, value);
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

it("сохраненное видит новая вкладка", async () => {
  const one = meeting();
  await createLocalStore().save(one);
  expect(await createLocalStore().list()).toEqual([one]);
});

it("правка, корзина, добавление и удаление задач", async () => {
  const store = createLocalStore();
  const one = meeting();
  const [first, second] = one.tasks;
  await store.save(one);
  await store.updateTask(one.id, { ...first, done: true, deletedAt: "2026-12-24T10:00:00.000Z" });
  await store.deleteTasks([second.id]);
  await store.addTask(one.id, createTask({ ...task, title: "Новая" }));
  const [{ tasks }] = await store.list();
  expect(tasks.map(({ title, done }) => [title, done])).toEqual([["Подготовить макет", true], ["Новая", false]]);
  await store.removeMeeting(one.id);
  expect(await store.list()).toEqual([]);
});

it("переименование меняет только название, давняя встреча встает по дате", async () => {
  const store = createLocalStore();
  const recent = meeting();
  const old = { ...meeting(), date: "2025-01-10" };
  await store.save(recent);
  await store.save(old);
  await store.renameMeeting(recent.id, "Другое");
  expect(await store.list()).toEqual([{ ...recent, title: "Другое" }, old]);
});

it.each(["{не json", '{"a":1}', "null", "7"])("битые данные это пустой список: %s", async (raw) => {
  saved.set(LOCAL_KEY, raw);
  expect(await createLocalStore().list()).toEqual([]);
});

it("одна битая встреча не прячет остальные", async () => {
  const one = meeting();
  saved.set(LOCAL_KEY, JSON.stringify([{ id: 5 }, null, one]));
  expect(await createLocalStore().list()).toEqual([one]);
});

it("память переполнена: встреча остается в этой вкладке, потом записывается", async () => {
  const store = createLocalStore();
  const one = meeting();
  full = true;
  await expect(store.save(one)).rejects.toBeInstanceOf(NotPersistedError);
  expect(await store.list()).toEqual([one]);
  full = false;
  await store.shareWithTeam(one.id, null);
  expect(await createLocalStore().list()).toEqual([one]);
});

it("браузер запретил localStorage: приложение работает", async () => {
  vi.stubGlobal("localStorage", undefined);
  const store = createLocalStore();
  expect(await store.list()).toEqual([]);
  await expect(store.save(meeting())).rejects.toBeInstanceOf(NotPersistedError);
  expect(await store.list()).toHaveLength(1);
});
