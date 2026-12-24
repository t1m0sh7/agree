import { beforeEach, expect, it, vi } from "vitest";
import { createMeeting } from "./meeting";
import type { Meeting, MeetingStore, TaskChanges } from "./types";

// Настоящий код списка, но вместо базы управляемая подделка.
const remote = { meetings: [] as Meeting[], fail: false, reason: "network", calls: 0, changes: [] as TaskChanges[] };
const write = async () => {
  remote.calls++;
  if (remote.fail) throw new Error(remote.reason);
};
const fakeStore: MeetingStore = {
  list: async () => remote.meetings,
  save: write, renameMeeting: write, addTask: write, deleteTasks: write, removeMeeting: write, shareWithTeam: write,
  updateTask: async (meetingId, taskId, changes) => {
    await write();
    remote.changes.push(changes);
    const task = remote.meetings.find(({ id }) => id === meetingId)!.tasks.find(({ id }) => id === taskId)!;
    return Object.assign(task, changes);
  },
};
const auth = {
  getSession: async () => ({ data: { session: { user: { id: "u1", email: "a@b.ru" } } } }),
  onAuthStateChange: (listener: (event: string, session: unknown) => void) => { signOut = () => listener("SIGNED_OUT", null); },
};
let signOut = () => {};

vi.mock("@/lib/supabase/enabled", () => ({ isSupabaseEnabled: true }));
vi.mock("@/lib/supabase/client", () => ({ getSupabase: () => ({ auth }) }));
vi.mock("@/lib/supabase/store", () => ({ createSupabaseStore: () => fakeStore }));

const task = { title: "Макет", assignee: "Аня", deadline: null, dueDate: null, assignedBy: null, approach: null, quote: null };
const sample = () => createMeeting({ title: "Планерка", summary: "Итог", speakers: [], tasks: [task] }, "текст", "2026-12-24");

async function open() {
  vi.resetModules();
  const list = await import("./meetings");
  const { notice } = await import("./notice");
  return { ...list, notice };
}

beforeEach(() => {
  Object.assign(remote, { meetings: [], fail: false, reason: "network", calls: 0, changes: [] });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("document", { hidden: false, addEventListener: () => {} });
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) });
});

it("изменение видно сразу, до ответа базы", async () => {
  const { saveMeeting, peekMeetings } = await open();
  const saving = saveMeeting(sample());
  expect(peekMeetings()).toHaveLength(1);
  expect(await saving).toBe(true);
  expect(peekMeetings()).toHaveLength(1);
});

it("база отказала: изменение снимается, следующее остается, есть сообщение", async () => {
  const meeting = sample();
  remote.meetings = [meeting];
  const { updateTask, reloadMeetings, peekMeetings, notice } = await open();
  await reloadMeetings();
  remote.fail = true;
  const failed = updateTask(meeting.id, meeting.tasks[0].id, { done: true });
  expect(peekMeetings()[0].tasks[0].done).toBe(true);
  expect(await failed).toBe(false);
  expect(peekMeetings()[0].tasks[0].done).toBe(false);
  expect(notice.get()?.text).toContain("Не удалось сохранить");
  remote.fail = false;
  await updateTask(meeting.id, meeting.tasks[0].id, { title: "Другое" });
  expect(peekMeetings()[0].tasks[0].title).toBe("Другое");
});

it("правка коллеги не затирается и видна сразу после своей", async () => {
  const meeting = sample();
  remote.meetings = [structuredClone(meeting)];
  const { updateTask, reloadMeetings, peekMeetings } = await open();
  await reloadMeetings();
  const [{ id }] = meeting.tasks;
  remote.meetings = [{ ...meeting, tasks: [{ ...meeting.tasks[0], assignee: "Борис" }] }];
  await updateTask(meeting.id, id, { title: "Другое" });
  expect(remote.changes).toEqual([{ title: "Другое" }]);
  expect(peekMeetings()[0].tasks[0]).toMatchObject({ title: "Другое", assignee: "Борис" });
});

it("ничего не изменили: запроса нет", async () => {
  const { updateTask } = await open();
  expect(await updateTask("m", "t", {})).toBe(true);
  expect(remote.calls).toBe(0);
});

it("задачи больше нет: говорим об этом и перечитываем список", async () => {
  const meeting = sample();
  remote.meetings = [meeting];
  const { updateTask, reloadMeetings, peekMeetings, notice } = await open();
  await reloadMeetings();
  Object.assign(remote, { fail: true, reason: "task_gone", meetings: [{ ...meeting, tasks: [] }] });
  expect(await updateTask(meeting.id, meeting.tasks[0].id, { done: true })).toBe(false);
  await reloadMeetings();
  expect(notice.get()?.text).toContain("Этой задачи больше нет");
  expect(peekMeetings()[0].tasks).toEqual([]);
});

it("причину, которую назвала база, показываем словами", async () => {
  Object.assign(remote, { fail: true, reason: "too_many_meetings" });
  const { saveMeeting, notice } = await open();
  expect(await saveMeeting(sample())).toBe(false);
  expect(notice.get()?.text).toContain("уже 500 встреч");
});

it("вышел из аккаунта: его встречи исчезают сразу", async () => {
  const { saveMeeting, reloadMeetings, peekMeetings } = await open();
  await saveMeeting(sample());
  signOut();
  expect(peekMeetings()).toEqual([]);
  await reloadMeetings();
  expect(peekMeetings()).toEqual([]);
  expect(remote.calls).toBe(1);
});

it("перенос гостевых встреч: не записалось, значит осталось в браузере", async () => {
  const guest = sample();
  const { createLocalStore } = await import("./local");
  await createLocalStore().save(guest);
  const { moveGuestMeetings, guestCount, reloadMeetings, peekMeetings } = await open();
  await reloadMeetings();
  remote.fail = true;
  expect(await moveGuestMeetings()).toBe(false);
  expect(guestCount.get()).toBe(1);
  remote.fail = false;
  expect(await moveGuestMeetings()).toBe(true);
  expect(guestCount.get()).toBe(0);
  expect(peekMeetings().map(({ id }) => id)).toEqual([guest.id]);
});
