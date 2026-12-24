import { beforeEach, expect, it, vi } from "vitest";
import { explainError, explainResponse, safeNext } from "./auth-messages";

const log = vi.spyOn(console, "error").mockImplementation(() => {});
beforeEach(() => log.mockClear());

it("код ошибки становится понятным текстом", () => {
  expect(explainError({ code: "invalid_credentials", message: "Invalid login credentials" })).toContain("не подходят");
  expect(explainError(new Error("last_owner"))).toContain("передайте права");
  expect(explainError({ code: "PGRST303", message: "JWT expired" }, "Не удалось сохранить")).toContain("Войдите снова");
});

it.each([undefined, null, "строка", new Error("boom"), { code: "42P01" }])(
  "незнакомую ошибку не выдаем за сбой интернета: %s",
  (error) => expect(explainError(error)).toBe("Не получилось. Попробуйте еще раз чуть позже"),
);

it.each(["Failed to fetch", "NetworkError when attempting to fetch resource.", "TypeError: Load failed"])(
  "запрос не дошел, тогда говорим про интернет: %s",
  (message) => expect(explainError({ message }, "Не удалось сохранить")).toBe("Не удалось сохранить: нет связи с сервером. Проверьте интернет и попробуйте еще раз"),
);

it("в журнал идет код, но не текст ошибки с почтой", () => {
  explainError({ name: "AuthApiError", code: "new_code", status: 500, message: "anna@mail.ru is bad" });
  expect(log).toHaveBeenCalledWith("[client]", { name: "AuthApiError", code: "new_code", status: 500 });
});

it("текст сервера показываем и при незнакомом коде", () => {
  const message = "Сначала передайте права владельца другому участнику команды";
  expect(explainResponse({ error: { code: "код_которого_клиент_не_знает", message } })).toBe(message);
});

it.each([undefined, null, "<html>", {}, { error: { code: "internal" } }, { error: { message: " " } }])(
  "ответ не в нашем формате: общий текст, %j",
  (body) => expect(explainResponse(body)).toBe("Не получилось. Попробуйте еще раз чуть позже"),
);

it.each([
  ["/invite/abc-DEF_1", "/invite/abc-DEF_1"],
  ["//evil.example", "/"],
  ["https://evil.example", "/"],
  ["/invite/../account", "/"],
  [null, "/"],
])("куда вернуть после входа: %s", (next, expected) => expect(safeNext(next)).toBe(expected));
