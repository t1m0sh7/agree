// Проверки загруженной записи. Файл не пишем на диск, не запускаем и не декодируем: смотрим первые байты.
import { MAX_AUDIO_BYTES } from "@/lib/schema";

const IDLE_TIMEOUT_MS = 15_000;

// Одна расшифровка на весь сервер: файл лежит в памяти целиком, а ее там мало.
let busy = false;

/** Занимает место. false: сейчас расшифровывается другая запись. */
export function takeSlot(): boolean {
  if (busy) return false;
  busy = true;
  return true;
}

export function releaseSlot() {
  busy = false;
}

/**
 * Читает тело, считая настоящие байты: заголовку Content-Length верить нельзя. null: файл слишком большой.
 * Если данных нет 15 секунд, бросает TimeoutError: иначе замолчавшая загрузка держала бы место.
 */
export async function readAudio(request: Request, signal: AbortSignal): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!request.body) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const idle = new AbortController();
  const stop = () => idle.abort(new DOMException("upload stalled", "TimeoutError"));
  let timer = setTimeout(stop, IDLE_TIMEOUT_MS);
  const reader = request.body
    .pipeThrough(new TransformStream<Uint8Array, Uint8Array>(), { signal: AbortSignal.any([signal, idle.signal]) })
    .getReader();
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      clearTimeout(timer);
      timer = setTimeout(stop, IDLE_TIMEOUT_MS);
      size += part.value.byteLength;
      if (size > MAX_AUDIO_BYTES) {
        await reader.cancel(); // остальное не читаем
        return null;
      }
      chunks.push(part.value);
    }
  } finally {
    clearTimeout(timer);
  }
  const audio = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    audio.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return audio;
}

/** Тип записи по первым байтам. Имени файла и Content-Type не верим. null: это не поддерживаемое аудио. */
export function detectAudio(bytes: Uint8Array): string | null {
  const text = String.fromCharCode(...bytes.subarray(0, 12));
  if (text.startsWith("RIFF") && text.slice(8) === "WAVE") return "audio/wav";
  if (text.startsWith("OggS")) return "audio/ogg";
  if (text.startsWith("\x1a\x45\xdf\xa3")) return "audio/webm";
  // После ftyp стоит метка формата. Список нужен, потому что так же начинаются картинки HEIC и AVIF.
  if (/^ftyp(M4A |M4B |mp4[12]|iso[m2-6]|3gp\d)/.test(text.slice(4))) return "audio/mp4";
  // MP3 начинается с метки ID3 или сразу с кадра: 11 единичных битов, затем слой III.
  if (text.startsWith("ID3")) return "audio/mpeg";
  if (bytes[0] === 0xff && (bytes[1] & 0xe6) === 0xe2) return "audio/mpeg";
  return null;
}
