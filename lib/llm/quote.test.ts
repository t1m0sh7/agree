import { describe, expect, it } from "vitest";
import { createQuoteFinder, MAX_QUOTE_LENGTH } from "./quote";

const findQuote = (quote: string | null, transcript: string) => createQuoteFinder(transcript)(quote);

const TEXT = `Марина: Ещё раз: «Отчёт»  нужен к пятнице — Борис, сделаешь?
Борис: Да, сделаю.
До конца  дня пришлю.`;

describe("findQuote", () => {
  it.each([
    ["дословно", "Борис, сделаешь?", "Борис, сделаешь?"],
    ["ё, кавычки, пробелы, тире и регистр", 'еще раз: "отчет" нужен к пятнице - Борис', "Ещё раз: «Отчёт»  нужен к пятнице — Борис"],
    ["перенос строки", "Да, сделаю. До конца дня пришлю.", "Да, сделаю.\nДо конца  дня пришлю."],
    ["пробелы и кавычки по краям самой цитаты", ' «Да, сделаю.» ', "Да, сделаю."],
  ])("находит и возвращает исходный текст: %s", (_name, quote, expected) => {
    expect(findQuote(quote, TEXT)).toBe(expected);
  });

  it.each([
    ["пересказ", "Борис сделает отчет"],
    ["пропуск внутри", "Отчёт нужен ... сделаешь?"],
    ["пустая строка", ""],
    ["только пробелы и кавычки", ' "" '],
  ])("не находит: %s", (_name, quote) => {
    expect(findQuote(quote, TEXT)).toBeNull();
  });

  it("null остается null", () => {
    expect(findQuote(null, TEXT)).toBeNull();
  });

  it("буквы, которые меняют длину в нижнем регистре, не сдвигают фрагмент", () => {
    expect(findQuote("Борис сделает", "İİİ: Борис сделает отчет")).toBe("Борис сделает");
  });

  it("цитату длиннее 1000 знаков не ищет", () => {
    const long = "слово ".repeat(200).trim();
    expect(findQuote(long, long)).toBeNull();
  });

  // Раньше время росло квадратично: 30 задач занимали больше 10 секунд.
  it("30 цитат в тексте на 100 000 знаков находит быстрее секунды", () => {
    const text = "а б ".repeat(25_000);
    const startedAt = performance.now();
    const find = createQuoteFinder(text);
    for (let i = 0; i < 30; i++) expect(find("а б а б")).toBe("а б а б");
    expect(performance.now() - startedAt).toBeLessThan(1000);
  });

  it("слишком длинную цитату обрезает по слову", () => {
    const long = "слово ".repeat(100).trim();
    const quote = findQuote(long, long)!;
    expect(quote.length).toBeLessThanOrEqual(MAX_QUOTE_LENGTH);
    expect(quote).toMatch(/ слово$/);
  });
});
