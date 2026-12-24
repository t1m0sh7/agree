import { MAX_AUDIO_BYTES, MAX_TRANSCRIPT_LENGTH, type TranscribeErrorCode, type TranscribeResponse } from "@/lib/schema";
import { detectAudio, readAudio, releaseSlot, takeSlot } from "@/lib/server/audio";
import { ElevenLabsError, transcribe } from "@/lib/server/elevenlabs";
import { AUDIO_LIMIT, returnAudioAttempt, takeAudioAttempt } from "@/lib/server/limits";
import { errorLabel, getAdminClient, readUser } from "@/lib/server/supabase";

// Порядок пределов: загрузка 120 с, расшифровка 240 с.
export const maxDuration = 370;
const UPLOAD_TIMEOUT_MS = 120_000;
const TRANSCRIBE_TIMEOUT_MS = 240_000;

const ERRORS: Record<TranscribeErrorCode, { status: number; message: string }> = {
  audio_disabled: { status: 503, message: "Расшифровка аудио пока не подключена. Вставьте текст встречи" },
  unauthorized: { status: 401, message: "Войдите в аккаунт, чтобы загружать аудио" },
  audio_busy: { status: 429, message: "Сейчас расшифровывается другая запись, попробуйте через пару минут" },
  audio_user_limit: { status: 429, message: `На сегодня все: можно загрузить ${AUDIO_LIMIT} записей в день. Новые можно загрузить после 3:00 по Москве` },
  audio_service_limit: { status: 429, message: "На сегодня сервис исчерпал лимит расшифровок. Попробуйте после 3:00 по Москве или вставьте текст" },
  audio_too_large: { status: 413, message: `Файл слишком большой. Можно загрузить до ${MAX_AUDIO_BYTES / 1024 / 1024} МБ` },
  audio_wrong_type: { status: 415, message: "Этот файл не подходит. Загрузите запись в mp3, m4a, wav, ogg или webm" },
  audio_unreadable: { status: 422, message: "Не получилось прочитать запись. Возможно, файл поврежден" },
  audio_no_speech: { status: 422, message: "В записи не слышно речи. Попробуйте другой файл" },
  audio_upload_timeout: { status: 504, message: "Файл не успел загрузиться. Проверьте интернет или возьмите запись меньше" },
  audio_timeout: { status: 504, message: "Расшифровка заняла слишком много времени. Попробуйте запись короче" },
  audio_failed: { status: 502, message: "Не получилось расшифровать запись. Попробуйте позже или вставьте текст" },
};

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const admin = getAdminClient();
  if (!apiKey || !admin) return errorResponse("audio_disabled");

  // Всё дешевое проверяем до чтения тела: кто это, свободно ли место, остался ли лимит.
  let userId: string | undefined;
  try {
    userId = (await readUser(admin, request))?.id;
  } catch (error) {
    return failure(error);
  }
  if (!userId) return errorResponse("unauthorized");
  if (!takeSlot()) return errorResponse("audio_busy");

  try {
    const denied = await takeAudioAttempt(admin, userId); // база не ответила: бросает, бесплатно не пускаем
    if (denied) return errorResponse(denied);

    let paid = false;
    try {
      const audio = await readAudio(request, withTimeout(request, UPLOAD_TIMEOUT_MS));
      if (!audio) return errorResponse("audio_too_large");
      const type = detectAudio(audio);
      if (!type) return errorResponse("audio_wrong_type");

      paid = true;
      return answer(await transcribe(audio, type, apiKey, withTimeout(request, TRANSCRIBE_TIMEOUT_MS)));
    } catch (error) {
      if (!paid && isTimeout(error)) return errorResponse("audio_upload_timeout"); // до расшифровки не дошло
      if (didNotRun(error)) paid = false;
      throw error;
    } finally {
      if (!paid) await returnAudioAttempt(admin, userId);
    }
  } catch (error) {
    return failure(error);
  } finally {
    releaseSlot();
  }
}

/** Отменяет работу по таймауту или когда человек закрыл страницу. */
const withTimeout = (request: Request, ms: number) => AbortSignal.any([request.signal, AbortSignal.timeout(ms)]);

const isTimeout = (error: unknown) => error instanceof Error && error.name === "TimeoutError";

/** ElevenLabs не взялся за запись: нет связи, неверный ключ, кончились деньги, перегрузка. Попытку возвращаем. */
const didNotRun = (error: unknown) =>
  error instanceof ElevenLabsError && ([0, 401, 402, 403, 429].includes(error.status) || error.status >= 500);

function answer(transcript: string): Response {
  if (!transcript) return errorResponse("audio_no_speech");
  if (transcript.length <= MAX_TRANSCRIPT_LENGTH) return Response.json({ transcript, notice: null } satisfies TranscribeResponse);
  // За расшифровку уже заплачено, поэтому отдаем начало, а не ошибку.
  const limit = MAX_TRANSCRIPT_LENGTH.toLocaleString("ru-RU");
  return Response.json({
    transcript: transcript.slice(0, MAX_TRANSCRIPT_LENGTH).replace(/\s+\S*$/, ""),
    notice: `Запись очень длинная. В текст вошло только начало, до ${limit} символов`,
  } satisfies TranscribeResponse);
}

// В лог идут только код и метка ошибки, без содержимого записи.
function failure(error: unknown): Response {
  let code: TranscribeErrorCode = "audio_failed";
  if (error instanceof ElevenLabsError && [400, 422].includes(error.status)) code = "audio_unreadable";
  if (isTimeout(error)) code = "audio_timeout";
  console.error("[transcribe]", code, errorLabel(error));
  return errorResponse(code);
}

function errorResponse(code: TranscribeErrorCode): Response {
  const { status, message } = ERRORS[code];
  return Response.json({ error: { code, message } }, { status });
}
