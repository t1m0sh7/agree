import { beforeEach, expect, it, vi } from "vitest";
import { createMeeting } from "./meeting";

vi.mock("./meetings", () => ({ saveMeeting: vi.fn() }));
vi.mock("@/lib/supabase/enabled", () => ({ isSupabaseEnabled: false }));

const KEY = "dogovorilis:unfinished:v1";
const meeting = createMeeting({ title: "Планерка", summary: "Итог", speakers: [], tasks: [] }, "текст", "2026-12-24");
const user = (id: string) => ({ status: "user", id, email: "a@b.ru" }) as const;
let page: EventTarget;
let kept: Map<string, string>;

/** Новая загрузка страницы: память пустая, sessionStorage прежний. */
async function open(typed?: { text: string; date: null }) {
  vi.resetModules();
  page = new EventTarget();
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  vi.stubGlobal("removeEventListener", page.removeEventListener.bind(page));
  const { keepUnfinished, forgetUnfinished } = await import("./unfinished");
  const { draft } = await import("./draft");
  const { analysis } = await import("./analysis");
  const { session } = await import("./session");
  if (typed) draft.set(typed);
  await keepUnfinished();
  return { draft, analysis, session, forgetUnfinished };
}
const leave = () => page.dispatchEvent(new Event("pagehide"));

beforeEach(() => {
  kept = new Map();
  vi.stubGlobal("document", { hidden: false, addEventListener: () => {} });
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
    removeItem: (key: string) => kept.delete(key),
  });
});

it("обновили страницу: текст, дата и несохраненная встреча на месте", async () => {
  const before = await open();
  before.draft.set({ text: "черновик", date: "2026-12-21" });
  before.analysis.set({ status: "success", meeting, saving: "wait" });
  leave();
  const after = await open();
  expect(after.draft.get()).toEqual({ text: "черновик", date: "2026-12-21" });
  expect(after.analysis.get()).toEqual({ status: "success", meeting, saving: "failed" });
});

it("текст в поле вернул сам браузер: дата возвращается тоже, а новый текст не трогаем", async () => {
  const kept = { text: "черновик", date: "2026-12-21" };
  const before = await open();
  before.draft.set(kept);
  leave();
  const after = await open({ text: "черновик", date: null });
  expect(after.draft.get()).toEqual(kept);
  leave();
  const typed = await open({ text: "другой", date: null });
  expect(typed.draft.get()).toEqual({ text: "другой", date: null });
});

it("сохраненную встречу не храним", async () => {
  const { analysis } = await open();
  analysis.set({ status: "success", meeting, saving: "done" });
  leave();
  expect(kept.has(KEY)).toBe(false);
});

it("вышел сам: ничего не остается ни на экране, ни в хранилище", async () => {
  const { draft, session, forgetUnfinished } = await open();
  session.set(user("u1"));
  draft.set({ text: "личное", date: null });
  leave();
  session.set({ status: "guest" });
  expect(draft.get().text).toBe("");
  forgetUnfinished();
  expect(kept.size).toBe(0);
});

it("вход истек: гостю чужое не показываем, вернувшемуся отдаем, другому стираем", async () => {
  const first = await open();
  first.session.set(user("u1"));
  first.draft.set({ text: "личное", date: null });
  leave();
  const copy = new Map(kept);

  const same = await open();
  expect(same.draft.get().text).toBe("");
  same.session.set(user("u1"));
  expect(same.draft.get().text).toBe("личное");

  kept = copy;
  const other = await open();
  other.session.set(user("u2"));
  expect(other.draft.get().text).toBe("");
  expect(kept.size).toBe(0);
});

it("перед уходом спрашиваем, только пока встреча не записана", async () => {
  const { analysis } = await open();
  const isAsked = () => !page.dispatchEvent(new Event("beforeunload", { cancelable: true }));
  expect(isAsked()).toBe(false);
  analysis.set({ status: "success", meeting, saving: "failed" });
  expect(isAsked()).toBe(true);
  analysis.set({ status: "success", meeting, saving: "done" });
  expect(isAsked()).toBe(false);
});
