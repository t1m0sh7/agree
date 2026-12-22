import { apiErrorSchema, meetingSummarySchema, type MeetingSummary } from "@/lib/schema";

const REQUEST_TIMEOUT_MS = 60_000;

const NETWORK_MESSAGE =
  "Не удалось связаться с сервером. Проверьте интернет и попробуйте еще раз";
const TIMEOUT_MESSAGE = "Обработка заняла слишком много времени. Попробуйте еще раз";
const RATE_LIMITED_MESSAGE = "Сейчас слишком много запросов. Подождите несколько минут и попробуйте еще раз";
const FAILED_MESSAGE = "Не получилось обработать текст. Попробуйте еще раз";

export type SummaryOutcome =
  | { ok: true; summary: MeetingSummary }
  | { ok: false; message: string };

/** Отправляет текст на сервер. Не бросает: любой сбой превращается в сообщение для пользователя. */
export async function requestSummary(transcript: string): Promise<SummaryOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transcript }),
      signal: controller.signal,
    });
    // Читаем текстом: платформа при таймауте может вернуть HTML вместо JSON.
    const body = parseJson(await response.text());

    if (response.ok) {
      const summary = meetingSummarySchema.safeParse(body);
      return summary.success
        ? { ok: true, summary: summary.data }
        : { ok: false, message: FAILED_MESSAGE };
    }

    const apiError = apiErrorSchema.safeParse(body);
    if (apiError.success) return { ok: false, message: apiError.data.error.message };
    // Ответ не от нашего роута, а от платформы: 429 дает Vercel Firewall, 504 таймаут функции.
    if (response.status === 429) return { ok: false, message: RATE_LIMITED_MESSAGE };
    if (response.status === 504) return { ok: false, message: TIMEOUT_MESSAGE };
    return { ok: false, message: FAILED_MESSAGE };
  } catch {
    return { ok: false, message: controller.signal.aborted ? TIMEOUT_MESSAGE : NETWORK_MESSAGE };
  } finally {
    clearTimeout(timer);
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
