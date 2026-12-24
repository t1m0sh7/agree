import { expect, it } from "vitest";
import { explainError, safeNext } from "./auth-messages";

it("код ошибки становится понятным текстом", () => {
  expect(explainError({ code: "invalid_credentials", message: "Invalid login credentials" })).toContain("не подходят");
  expect(explainError(new Error("last_owner"))).toContain("передайте права");
});

it.each([undefined, null, "строка", new Error("Failed to fetch"), { code: "42P01" }])(
  "незнакомая ошибка не показывает технических слов: %s",
  (error) => expect(explainError(error)).toBe("Не получилось. Проверьте интернет и попробуйте еще раз"),
);

it.each([
  ["/invite/abc-DEF_1", "/invite/abc-DEF_1"],
  ["//evil.example", "/"],
  ["https://evil.example", "/"],
  ["/invite/../account", "/"],
  [null, "/"],
])("куда вернуть после входа: %s", (next, expected) => expect(safeNext(next)).toBe(expected));
