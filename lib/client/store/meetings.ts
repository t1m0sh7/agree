// Список встреч для всех страниц. Изменение видно сразу, запись идет следом.
// Не записалось: изменение снимается, а пользователь видит, что случилось.
import { useEffect } from "react";
import { explainError } from "@/lib/client/auth-messages";
import {
  addingTask,
  deletingTasks,
  newestFirst,
  removingMeeting,
  renaming,
  saving,
  sharing,
  updatingTask,
  type Change,
} from "./changes";
import { createLocalStore, NotPersistedError } from "./local";
import { notify } from "./notice";
import { loadSupabase, session, startSession } from "./session";
import type { Meeting, MeetingStore, StoredTask, TaskChanges } from "./types";
import { createValue, useValue } from "./value";

type State = { status: "loading" | "ready" | "failed"; meetings: Meeting[]; problem?: string };

const NOT_PERSISTED_MESSAGE =
  "Браузер не дает сохранить данные: они останутся здесь, пока открыта вкладка";

const localStore = createLocalStore();
const state = createValue<State>({ status: "loading", meetings: [] });

let store: MeetingStore = localStore;
let saved: Meeting[] = []; // что точно лежит в хранилище
let waiting: Change[] = []; // что уже показано, но еще записывается
let queue: Promise<unknown> = Promise.resolve(); // записи идут строго по очереди

function show(status: State["status"] = state.get().status) {
  state.set({ status, meetings: waiting.reduce((meetings, change) => change(meetings), saved) });
}

function inQueue<T>(job: () => Promise<T>): Promise<T> {
  const result = queue.then(job);
  queue = result.catch(() => {});
  return result;
}

/** true: записано. Об ошибке сообщает сама. write может вернуть то, что на самом деле легло в базу. */
function change(apply: Change, write: (store: MeetingStore) => Promise<Change | void>): Promise<boolean> {
  start();
  waiting = [...waiting, apply];
  show();
  return inQueue(async () => {
    let ok = true;
    let written = apply;
    try {
      written = (await write(store)) ?? apply;
    } catch (error) {
      ok = error instanceof NotPersistedError; // изменение живо, но только в этой вкладке
      notify(ok ? NOT_PERSISTED_MESSAGE : explainError(error, "Не удалось сохранить"));
      if (error instanceof Error && error.message === "task_gone") void reloadMeetings();
    }
    if (ok) saved = written(saved);
    waiting = waiting.filter((item) => item !== apply);
    show();
    return ok;
  });
}

export const saveMeeting = (meeting: Meeting) =>
  change(saving(meeting), (to) => to.save(meeting));
export const renameMeeting = (id: string, title: string) =>
  change(renaming(id, title), (to) => to.renameMeeting(id, title));
export async function updateTask(meetingId: string, taskId: string, changes: TaskChanges): Promise<boolean> {
  if (Object.keys(changes).length === 0) return true;
  return change(updatingTask(meetingId, taskId, changes), async (to) =>
    updatingTask(meetingId, taskId, await to.updateTask(meetingId, taskId, changes)),
  );
}
export const addTask = (meetingId: string, task: StoredTask) =>
  change(addingTask(meetingId, task), (to) => to.addTask(meetingId, task));
export async function deleteTasks(ids: string[]) {
  await change(deletingTasks(ids), (to) => to.deleteTasks(ids));
  await reloadMeetings(); // задача, которую коллега успел вернуть, не удалилась: показываем ее снова
}
export const removeMeeting = (id: string) =>
  change(removingMeeting(id), (to) => to.removeMeeting(id));
export const shareWithTeam = (id: string, teamId: string | null) =>
  change(sharing(id, teamId), (to) => to.shareWithTeam(id, teamId));

/** Читает список заново: первый вход, «Повторить», возвращение на вкладку. */
export function reloadMeetings(): Promise<void> {
  start();
  return inQueue(async () => {
    try {
      saved = newestFirst(await store.list());
      show("ready");
    } catch (error) {
      const text = explainError(error, "Не удалось загрузить встречи"); // заодно пишет код в журнал
      // Уже показанный список не убираем из-за одного неудачного обновления.
      if (state.get().status !== "ready") state.set({ status: "failed", meetings: [], problem: text });
    }
  });
}

let started = false;

function start() {
  if (started) return;
  started = true;
  // Пока не ясно, кто вошел, записи ждут в очереди: иначе встреча попала бы не в то хранилище.
  void inQueue(async () => {
    await startSession();
    session.subscribe(switchStore);
    await openStore();
  });
  void reloadMeetings();
  addEventListener("storage", () => void reloadMeetings()); // правка в соседней вкладке
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && store !== localStore) void reloadMeetings(); // правка коллеги
  });
}

/** Вошли или вышли: чужой список сразу убираем с экрана. */
function switchStore() {
  state.set({ status: "loading", meetings: [] });
  void inQueue(openStore);
  void reloadMeetings();
}

async function openStore() {
  saved = [];
  store = localStore;
  await countGuestMeetings();
  if (session.get().status !== "user") return;
  try {
    const [client, { createSupabaseStore }] = await Promise.all([
      loadSupabase(),
      import("@/lib/supabase/store"),
    ]);
    store = createSupabaseStore(client);
  } catch {
    notify("Не удалось открыть аккаунт, встречи пока сохраняются в этом браузере. Обновите страницу");
  }
}

/** Список прямо сейчас, для обработчиков событий. На экране нужен useMeetings. */
export const peekMeetings = () => state.get().meetings;

export function useMeetings() {
  useEffect(start, []);
  return useValue(state);
}

/** Сколько встреч человек сделал до входа. Они ждут в браузере, у гостя здесь 0. */
export const guestCount = createValue(0);

async function countGuestMeetings() {
  guestCount.set(session.get().status === "user" ? (await localStore.list()).length : 0);
}

/** Переносит их в аккаунт. Из браузера убирает только то, что записалось. true: перенеслись все. */
export async function moveGuestMeetings(): Promise<boolean> {
  if (store === localStore) return false;
  for (const meeting of await localStore.list()) {
    if (await saveMeeting(meeting)) await localStore.removeMeeting(meeting.id).catch(() => {});
    await countGuestMeetings();
  }
  return guestCount.get() === 0;
}
