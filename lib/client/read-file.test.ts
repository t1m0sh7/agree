import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/enabled", () => ({ isSupabaseEnabled: true }));

const bytes = (...values: number[]) => new Uint8Array(values);
async function load(audio: string) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_AUDIO_ENABLED", audio);
  return import("./read-file");
}
beforeEach(() => vi.unstubAllEnvs());

it("UTF-8 с меткой в начале и переводами строк Windows", async () => {
  const { decodeText } = await load("");
  expect(decodeText(new TextEncoder().encode("\uFEFFАня\r\nБорис"))).toBe("Аня\nБорис");
});

it("windows-1251, если это не UTF-8", async () => {
  const { decodeText } = await load("");
  expect(decodeText(bytes(0xc0, 0xed, 0xff))).toBe("Аня");
});

it.each([
  ["LE", [0xff, 0xfe, 0x10, 0x04, 0x3d, 0x04, 0x4f, 0x04]],
  ["BE", [0xfe, 0xff, 0x04, 0x10, 0x04, 0x3d, 0x04, 0x4f]],
])("UTF-16 %s узнаем по метке в начале", async (_name, values) => {
  const { decodeText } = await load("");
  expect(decodeText(bytes(...values))).toBe("Аня");
});

it("двоичный файл с расширением .txt не берем", async () => {
  const { decodeText } = await load("");
  expect(decodeText(bytes(0x4d, 0x5a, 0x00, 0x03))).toBeNull();
});

it("без аудио принимаем только .txt и про аудио не говорим", async () => {
  const { checkFile, ACCEPT } = await load("");
  expect(ACCEPT).toBe(".txt");
  expect(checkFile({ name: "Встреча.TXT", size: 10 })).toEqual({ kind: "text" });
  expect(checkFile({ name: "call.mp3", size: 10 })).toEqual({ problem: "Подойдет только текстовый файл .txt" });
});

it("с аудио: размер и расширение", async () => {
  const { checkFile } = await load("1");
  expect(checkFile({ name: "call.m4a", size: 25 * 1024 * 1024 })).toEqual({ kind: "audio" });
  expect(checkFile({ name: "call.m4a", size: 25 * 1024 * 1024 + 1 })).toHaveProperty("problem");
  expect(checkFile({ name: "big.txt", size: 1024 * 1024 + 1 })).toHaveProperty("problem");
  expect(checkFile({ name: "empty.txt", size: 0 })).toEqual({ problem: "Файл пустой" });
  expect(checkFile({ name: "photo.txt.exe", size: 10 })).toHaveProperty("problem");
});
