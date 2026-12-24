// Разбор встречи. Живет отдельно от страницы: можно уйти в другой раздел и вернуться, он не потеряется
// и не запустится второй раз.
import { EXAMPLE_ANSWER, EXAMPLE_TEXT } from "@/lib/client/example";
import { requestSummary, type SummaryOutcome } from "@/lib/client/request-summary";
import type { ApiErrorCode } from "@/lib/schema";
import { clearDraft, draft } from "./draft";
import { createMeeting } from "./meeting";
import { saveMeeting } from "./meetings";
import { notify } from "./notice";
import type { Meeting } from "./types";
import { createValue } from "./value";

/** Записана ли встреча. Пока не "done", она есть только здесь, и терять ее нельзя. */
type Saving = "wait" | "failed" | "done";

// Одно состояние на экран: новый запрос всегда убирает прошлый результат,
// поэтому после сбоя старое резюме не остается рядом с ошибкой.
type Analysis =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string; code?: ApiErrorCode }
  | { status: "success"; meeting: Meeting; saving: Saving };

export const analysis = createValue<Analysis>({ status: "idle" });

const EXAMPLE_WAIT_MS = 2_700; // столько же модель думала над этим текстом

const isAway = () => location.pathname !== "/";

export async function analyze(text: string, date: string) {
  const now = analysis.get();
  if (now.status === "loading") return;
  if (now.status === "success" && now.saving !== "done") return notify("Сначала сохраните прошлую встречу");

  const current: Analysis = { status: "loading" };
  analysis.set(current);
  const outcome = text === EXAMPLE_TEXT ? await showExample() : await requestSummary(text, date);
  if (analysis.get() !== current) return; // пока ждали ответа, человек вышел из аккаунта

  if (!outcome.ok) {
    analysis.set({ status: "error", message: outcome.message, code: outcome.code });
    if (isAway()) notify("Встречу обработать не удалось. Текст ждет вас на главной");
    return;
  }
  // Текст разобран: освобождаем поле. Если человек успел его поправить, не трогаем.
  if (draft.get().text === text) clearDraft();
  await save(createMeeting(outcome.summary, text, date));
}

/** Ответ на пример известен заранее: ждем как настоящий, но запрос не отправляем. */
async function showExample(): Promise<SummaryOutcome> {
  await new Promise((resolve) => setTimeout(resolve, EXAMPLE_WAIT_MS));
  return { ok: true, summary: EXAMPLE_ANSWER };
}

/** Разбор виден сразу. Не записался: остается на экране, и его можно сохранить еще раз. */
export async function save(meeting: Meeting) {
  analysis.set({ status: "success", meeting, saving: "wait" });
  const isSaved = await saveMeeting(meeting);
  const now = analysis.get();
  if (now.status !== "success" || now.meeting !== meeting) return; // вышли из аккаунта, пока писали
  analysis.set({ ...now, saving: isSaved ? "done" : "failed" });
  if (isSaved && isAway()) notify(`Готово: «${meeting.title}» в истории`);
}

export const resetAnalysis = () => analysis.set({ status: "idle" });

/** Ушли с главной: показанное больше не нужно, кроме того, что идет или еще не записано. */
export function leaveAnalysis() {
  const now = analysis.get();
  if (now.status === "error" || (now.status === "success" && now.saving === "done")) resetAnalysis();
}
