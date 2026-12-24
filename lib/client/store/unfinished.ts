// Незаконченная работа на главной: текст, дата и несохраненная встреча. Обновление страницы она переживает,
// а выход из аккаунта нет. Лежит в sessionStorage, то есть только в этой вкладке.
import { z } from "zod";
import { analysis, resetAnalysis } from "./analysis";
import { clearDraft, draft } from "./draft";
import { meetingSchema } from "./local";
import { session, startSession } from "./session";

const KEY = "dogovorilis:unfinished:v1";
const schema = z.object({
  owner: z.string().nullable(), // id пользователя, у гостя null
  text: z.string(),
  date: z.string().nullable(),
  meeting: meetingSchema.nullable(),
});

let owner: string | null = null; // чья работа сейчас на экране
let isStarted = false;

export async function keepUnfinished() {
  if (isStarted) return;
  isStarted = true;
  await startSession();
  switchOwner();
  session.subscribe(switchOwner);
  addEventListener("pagehide", write);
  document.addEventListener("visibilitychange", () => document.hidden && write()); // телефон закрывает вкладку молча
  warnBeforeExit();
  analysis.subscribe(warnBeforeExit);
}

/** Выход из аккаунта: следующему человеку за этим компьютером ничего не достается. */
export function forgetUnfinished() {
  clearDraft();
  resetAnalysis();
  owner = null;
  remove();
}

function switchOwner() {
  const now = session.get();
  const id = now.status === "user" ? now.id : null;
  const isSignedOut = now.status === "guest" && !now.isExpired;
  if (owner && (isSignedOut || (id && id !== owner))) forgetUnfinished();
  owner = id ?? owner; // сессия истекла: работа все еще принадлежит тому же человеку
  restore(id);
}

function restore(id: string | null) {
  const kept = read();
  if (!kept) return;
  if (kept.owner !== null && kept.owner !== id) {
    if (id) remove(); // вошел другой человек. Гостю не показываем, но и не стираем: он может войти снова
    return;
  }
  remove();
  const { text, date } = draft.get();
  // Firefox сам возвращает текст в поле, но не дату.
  if (!text || (text === kept.text && date === null)) draft.set({ text: kept.text, date: kept.date });
  if (kept.meeting && analysis.get().status === "idle") {
    analysis.set({ status: "success", meeting: kept.meeting, saving: "failed" });
  }
}

function write() {
  const { text, date } = draft.get();
  const meeting = unsavedMeeting();
  if (!text && !meeting) {
    if (read()?.owner === owner) remove();
    return;
  }
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ owner, text, date, meeting }));
  } catch {
    // хранилище закрыто или переполнено: остается предупреждение перед уходом
  }
}

/** Разобранная встреча, которой еще нет ни в базе, ни в браузере. */
export function unsavedMeeting() {
  const now = analysis.get();
  return now.status === "success" && now.saving !== "done" ? now.meeting : null;
}

function warnBeforeExit() {
  if (unsavedMeeting()) addEventListener("beforeunload", ask);
  else removeEventListener("beforeunload", ask);
}

const ask = (event: BeforeUnloadEvent) => event.preventDefault();

function read() {
  try {
    return schema.safeParse(JSON.parse(sessionStorage.getItem(KEY) ?? "null")).data;
  } catch {
    return undefined;
  }
}

function remove() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // хранилище закрыто: в нем ничего и нет
  }
}
