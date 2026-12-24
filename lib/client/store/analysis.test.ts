import { beforeEach, expect, it, vi } from "vitest";
import { EXAMPLE_ANSWER, EXAMPLE_TEXT } from "@/lib/client/example";
import { meetingSummarySchema } from "@/lib/schema";
import { analysis, analyze, leaveAnalysis, resetAnalysis, save } from "./analysis";
import { draft } from "./draft";
import { notice } from "./notice";

const summary = { title: "Планерка", summary: "Итог", speakers: [], tasks: [] };
const { requestSummary, saveMeeting } = vi.hoisted(() => ({ requestSummary: vi.fn(), saveMeeting: vi.fn() }));
vi.mock("@/lib/client/request-summary", () => ({ requestSummary }));
vi.mock("./meetings", () => ({ saveMeeting }));

const write = (text: string) => draft.set({ text, date: "2026-12-21" });

beforeEach(() => {
  vi.stubGlobal("location", { pathname: "/" });
  analysis.set({ status: "idle" });
  notice.set(null);
  write("текст");
  requestSummary.mockReset().mockResolvedValue({ ok: true, summary });
  saveMeeting.mockReset().mockResolvedValue(true);
});

it("разобрали: поле пустое, результат на экране", async () => {
  await analyze("текст", "2026-12-21");
  expect(draft.get()).toEqual({ text: "", date: null });
  expect(analysis.get()).toMatchObject({ status: "success", saving: "done", meeting: { transcript: "текст" } });
});

it("пример: запрос не уходит, ответ готовый, дальше все как обычно", async () => {
  vi.useFakeTimers();
  write(EXAMPLE_TEXT);
  const running = analyze(EXAMPLE_TEXT, "2026-12-21");
  expect(analysis.get().status).toBe("loading");
  await vi.advanceTimersByTimeAsync(3_000);
  await running;
  vi.useRealTimers();
  expect(requestSummary).not.toHaveBeenCalled();
  expect(saveMeeting).toHaveBeenCalledTimes(1);
  expect(draft.get().text).toBe("");
  expect(analysis.get()).toMatchObject({ status: "success", meeting: { title: EXAMPLE_ANSWER.title } });
});

it("пример изменили хоть на символ: обычный запрос", async () => {
  await analyze(`${EXAMPLE_TEXT}!`, "2026-12-21");
  expect(requestSummary).toHaveBeenCalledWith(`${EXAMPLE_TEXT}!`, "2026-12-21");
});

it("готовый ответ подходит под нашу схему, а цитаты есть в тексте", () => {
  expect(meetingSummarySchema.parse(EXAMPLE_ANSWER)).toEqual(EXAMPLE_ANSWER);
  for (const { quote } of EXAMPLE_ANSWER.tasks) expect(EXAMPLE_TEXT).toContain(quote);
});

it("ошибка: текст и дата остаются", async () => {
  requestSummary.mockResolvedValue({ ok: false, message: "Не вышло" });
  await analyze("текст", "2026-12-21");
  expect(draft.get()).toEqual({ text: "текст", date: "2026-12-21" });
  expect(analysis.get()).toMatchObject({ status: "error", message: "Не вышло" });
});

it("поправили текст во время разбора: правка не пропадает", async () => {
  const running = analyze("текст", "2026-12-21");
  write("новый текст");
  await running;
  expect(draft.get().text).toBe("новый текст");
});

it("два нажатия подряд: запрос один", async () => {
  await Promise.all([analyze("текст", "2026-12-21"), analyze("текст", "2026-12-21")]);
  expect(requestSummary).toHaveBeenCalledTimes(1);
});

/** Запись, которую тест завершает сам. */
function holdSaving() {
  let finish: (isSaved: boolean) => void = () => {};
  saveMeeting.mockReturnValueOnce(new Promise<boolean>((resolve) => (finish = resolve)));
  return (isSaved: boolean) => finish(isSaved);
}

it("ушли с главной, пока встреча пишется, и запись упала: встреча на месте", async () => {
  const finish = holdSaving();
  const running = analyze("текст", "2026-12-21");
  await vi.waitFor(() => expect(analysis.get()).toMatchObject({ saving: "wait" }));
  leaveAnalysis();
  finish(false);
  await running;
  expect(analysis.get()).toMatchObject({ saving: "failed", meeting: { transcript: "текст" } });
});

it("прошлая встреча не записана: новый разбор ее не вытесняет", async () => {
  saveMeeting.mockResolvedValueOnce(false);
  await analyze("текст", "2026-12-21");
  leaveAnalysis();
  await analyze("второй", "2026-12-21");
  expect(requestSummary).toHaveBeenCalledTimes(1);
  expect(notice.get()?.text).toBe("Сначала сохраните прошлую встречу");
  const now = analysis.get();
  if (now.status !== "success") throw new Error("разбор пропал");
  await save(now.meeting);
  expect(analysis.get()).toMatchObject({ saving: "done" });
  await analyze("второй", "2026-12-21");
  expect(requestSummary).toHaveBeenCalledTimes(2);
});

it("«Не сохранять» освобождает место для нового разбора", async () => {
  saveMeeting.mockResolvedValueOnce(false);
  await analyze("текст", "2026-12-21");
  resetAnalysis();
  await analyze("второй", "2026-12-21");
  expect(analysis.get()).toMatchObject({ saving: "done", meeting: { transcript: "второй" } });
});

it("вышли из аккаунта во время разбора: встреча не попадает к следующему человеку", async () => {
  const running = analyze("текст", "2026-12-21");
  resetAnalysis();
  await running;
  expect(saveMeeting).not.toHaveBeenCalled();
  expect(analysis.get()).toEqual({ status: "idle" });
});

it("ушли с главной до ответа: сообщение приходит в любом разделе", async () => {
  vi.stubGlobal("location", { pathname: "/history" });
  await analyze("текст", "2026-12-21");
  expect(notice.get()?.text).toBe("Готово: «Планерка» в истории");
});
