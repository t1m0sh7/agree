// Расшифровка аудио через ElevenLabs Scribe v3.
// https://elevenlabs.io/docs/api-reference/speech-to-text/convert
import { z } from "zod";

const URL = "https://api.elevenlabs.io/v1/speech-to-text";

const answerSchema = z.object({
  words: z.array(z.object({ text: z.string(), type: z.string(), speaker_id: z.string().nullish() })),
});

/** ElevenLabs ответил ошибкой, status 0: соединиться не удалось. В лог идет только статус: в тексте ответа могут быть слова из записи. */
export class ElevenLabsError extends Error {
  constructor(readonly status: number) {
    super(`elevenlabs ${status}`);
    this.name = "ElevenLabsError";
  }
}

/** Возвращает разговор построчно: «Спикер 1: ...». Пустая строка: речи в записи нет. */
export async function transcribe(
  audio: Uint8Array<ArrayBuffer>,
  type: string,
  apiKey: string,
  signal: AbortSignal,
): Promise<string> {
  const boundary = crypto.randomUUID();
  const response = await fetch(URL, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": `multipart/form-data; boundary=${boundary}` },
    body: buildForm(boundary, audio, type),
    signal,
  }).catch((error) => {
    throw signal.aborted ? error : new ElevenLabsError(0);
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new ElevenLabsError(response.status);
  }
  return toLines(answerSchema.parse(await response.json()).words);
}

/** Собираем форму сами: FormData с Blob после каждого файла оставляла в памяти десятки мегабайт. */
function buildForm(boundary: string, audio: Uint8Array<ArrayBuffer>, type: string) {
  const field = (name: string, value: string) =>
    `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`;
  const head =
    field("model_id", "scribe_v3") +
    field("diarize", "true") + // различать говорящих
    field("tag_audio_events", "false") + // без пометок вроде «(смех)»
    // Имя файла от клиента дальше не идет.
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="audio"\r\nContent-Type: ${type}\r\n\r\n`;
  return Buffer.concat([Buffer.from(head), audio, Buffer.from(`\r\n--${boundary}--\r\n`)]);
}

function toLines(words: z.infer<typeof answerSchema>["words"]): string {
  const speakers: string[] = []; // в порядке появления: место в списке дает номер
  const lines: { speaker: string; text: string }[] = [];
  for (const { text, type, speaker_id } of words) {
    if (type === "audio_event") continue;
    const speaker = speaker_id ?? lines.at(-1)?.speaker ?? "";
    if (type === "word" && lines.at(-1)?.speaker !== speaker) {
      if (!speakers.includes(speaker)) speakers.push(speaker);
      lines.push({ speaker, text: "" });
    }
    const line = lines.at(-1);
    if (line) line.text += text;
  }
  return lines
    .map(({ speaker, text }) => `Спикер ${speakers.indexOf(speaker) + 1}: ${text.replace(/\s+/g, " ").trim()}`)
    .join("\n");
}
