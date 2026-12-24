import { MAX_AUDIO_BYTES } from "@/lib/schema";
import { isSupabaseEnabled } from "@/lib/supabase/enabled";

export type FileKind = "text" | "audio";

const MB = 1024 * 1024;
const MAX_TEXT_BYTES = MB;
const AUDIO = /\.(mp3|m4a|wav|ogg|webm)$/i;

/** Аудио расшифровывает платный сервис, и только вошедшим: без аккаунтов его нет. */
export const isAudioEnabled = process.env.NEXT_PUBLIC_AUDIO_ENABLED === "1" && isSupabaseEnabled;

export const ACCEPT = isAudioEnabled ? ".txt,.mp3,.m4a,.wav,.ogg,.webm" : ".txt";

/** Что это за файл, или почему его нельзя взять. Смотрим только на имя и размер, сам файл еще не читаем. */
export function checkFile({ name, size }: { name: string; size: number }): { kind: FileKind } | { problem: string } {
  const kind = /\.txt$/i.test(name) ? "text" : isAudioEnabled && AUDIO.test(name) ? "audio" : null;
  if (!kind) {
    return { problem: isAudioEnabled ? "Подойдет текст .txt или запись mp3, m4a, wav, ogg, webm" : "Подойдет только текстовый файл .txt" };
  }
  if (size === 0) return { problem: "Файл пустой" };
  const limit = kind === "text" ? MAX_TEXT_BYTES : MAX_AUDIO_BYTES;
  if (size > limit) return { problem: `Файл слишком большой. Можно приложить до ${limit / MB} МБ` };
  return { kind };
}

/** Текст из байтов файла. null: это не текст, а переименованный в .txt файл. */
export function decodeText(bytes: Uint8Array): string | null {
  const text = new TextDecoder(encodingOf(bytes)).decode(bytes);
  if (text.includes("\0")) return null; // в тексте нулевых знаков не бывает, в программах и картинках они есть
  return text.replace(/\r\n?/g, "\n"); // так же переводы строк хранит поле ввода
}

function encodingOf(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le"; // «Юникод» в Блокноте
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return "utf-8";
  } catch {
    return "windows-1251"; // старый Блокнот
  }
}
