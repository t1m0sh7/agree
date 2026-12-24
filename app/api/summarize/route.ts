import { LlmError, MissingApiKeyError } from "@/lib/llm/errors";
import { summarizeMeeting } from "@/lib/llm/summarize";
import { MAX_TRANSCRIPT_LENGTH, summarizeRequestSchema, type ApiError, type ApiErrorCode } from "@/lib/schema";
import { GUEST_LIMIT, takeAttempt, USER_LIMIT } from "@/lib/server/limits";

// Час разговора модель разбирает до минуты. Порядок пределов: модель 110 с, роут 120 с, клиент 120 с.
export const maxDuration = 120;

// 100 000 символов: русский текст в UTF-8 это 200 КБ, а если каждый символ записан как \uXXXX, 600 КБ.
const MAX_BODY_BYTES = 640 * 1024;

const ERRORS: Record<ApiErrorCode, { status: number; message: string }> = {
  invalid_request: { status: 400, message: "Не удалось прочитать запрос. Обновите страницу и попробуйте еще раз" },
  invalid_meeting_date: { status: 400, message: "Проверьте дату встречи" },
  empty_transcript: { status: 400, message: "Вставьте текст встречи, чтобы получить резюме" },
  transcript_too_long: {
    status: 413,
    message: `Текст слишком длинный. Сократите его до ${MAX_TRANSCRIPT_LENGTH.toLocaleString("ru-RU")} символов`,
  },
  rate_limited: { status: 429, message: "Сейчас слишком много запросов. Подождите несколько минут и попробуйте еще раз" },
  guest_limit: {
    status: 429,
    message: `Без входа можно сделать ${GUEST_LIMIT} резюме в день. Войдите, чтобы делать до ${USER_LIMIT}`,
  },
  // Счетчики обнуляются в полночь по UTC, это 3:00 по Москве.
  user_limit: {
    status: 429,
    message: `Вы сделали ${USER_LIMIT} резюме за сегодня, это дневной предел. Новые можно сделать после 3:00 по Москве`,
  },
  service_limit: { status: 429, message: "Сегодня сервис больше не принимает встречи. Попробуйте после 3:00 по Москве" },
  llm_failed: { status: 502, message: "Не получилось обработать текст. Попробуйте еще раз" },
  llm_timeout: { status: 504, message: "Обработка заняла слишком много времени. Попробуйте еще раз" },
  internal: { status: 500, message: "На сервере что-то пошло не так. Попробуйте еще раз позже" },
};

export async function POST(request: Request): Promise<Response> {
  if (!isJson(request)) return errorResponse("invalid_request");
  // Отсекаем большое тело до чтения. Без Content-Length сработает только проверка длины текста ниже.
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return errorResponse("transcript_too_long");

  const body = summarizeRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    const onlyDate = body.error.issues.every((issue) => issue.path[0] === "meetingDate");
    return errorResponse(onlyDate ? "invalid_meeting_date" : "invalid_request");
  }

  const { meetingDate = null } = body.data;
  const transcript = body.data.transcript.replaceAll("\0", "").toWellFormed(); // NUL и половинки эмодзи не примут ни база, ни модель
  if (!transcript.trim()) return errorResponse("empty_transcript");
  if (transcript.length > MAX_TRANSCRIPT_LENGTH) return errorResponse("transcript_too_long");

  const attempt = await takeAttempt(request);
  if (attempt.denied) return errorResponse(attempt.denied);

  try {
    return Response.json(await summarizeMeeting(transcript, meetingDate));
  } catch (error) {
    const code = error instanceof LlmError ? error.code : "internal";
    logFailure(code, error);
    if (modelDidNotRun(error)) await attempt.giveBack();
    return errorResponse(code);
  }
}

// Попытку возвращаем, только если модель точно не работала. Оборванный ответ и таймаут уже оплачены:
// возвращая их, мы дали бы одному гостю исчерпать общий лимит.
function modelDidNotRun(error: unknown): boolean {
  if (error instanceof MissingApiKeyError) return true;
  return error instanceof LlmError && (error.reason === "connection" || error.reason.startsWith("api_"));
}

// Запрос с application/json чужой сайт без нашего разрешения (CORS) отправить не может, а с text/plain может.
function isJson(request: Request): boolean {
  const type = request.headers.get("content-type") ?? "";
  return type.split(";")[0].trim().toLowerCase() === "application/json"; // после ";" бывает charset
}

function errorResponse(code: ApiErrorCode): Response {
  const { status, message } = ERRORS[code];
  const body: ApiError = { error: { code, message } };
  return Response.json(body, { status });
}

// Только код и причина: в сообщении ошибки может оказаться текст встречи.
function logFailure(code: ApiErrorCode, error: unknown) {
  let reason = "unknown";
  if (error instanceof LlmError) reason = error.reason;
  else if (error instanceof Error) reason = error.name;
  console.error("[summarize]", code, reason);
}
