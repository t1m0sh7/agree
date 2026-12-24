import { explainError, explainResponse } from "@/lib/client/auth-messages";
import { getAccessToken } from "@/lib/client/store/session";
import { transcribeResponseSchema, type TranscribeResponse } from "@/lib/schema";

const TIMEOUT_MS = 380_000; // чуть дольше, чем ждет сам сервер

type Options = {
  /** Сколько отправлено, от 0 до 1. После 1 сервер расшифровывает. */
  onProgress: (part: number) => void;
  signal: AbortSignal;
};

/** Отправляет запись и ждет текст. Сбой бросает Error с сообщением для человека. */
export async function requestTranscript(file: File, { onProgress, signal }: Options): Promise<TranscribeResponse> {
  const token = await getAccessToken();
  signal.throwIfAborted();
  // XMLHttpRequest, а не fetch: только он сообщает, сколько уже отправлено.
  const xhr = new XMLHttpRequest();
  const body = await new Promise<unknown>((resolve, reject) => {
    xhr.open("POST", "/api/transcribe");
    xhr.timeout = TIMEOUT_MS;
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = ({ loaded, total }) => onProgress(loaded / total);
    xhr.upload.onload = () => onProgress(1);
    xhr.onload = () => resolve(parseJson(xhr.responseText));
    xhr.onerror = () => reject(new Error(explainError({ message: "Failed to fetch" }, "Не удалось отправить запись")));
    xhr.ontimeout = () => reject(new Error("Расшифровка заняла слишком много времени. Попробуйте запись короче"));
    signal.addEventListener("abort", () => {
      xhr.abort();
      reject(signal.reason);
    });
    xhr.send(file);
  });

  const result = transcribeResponseSchema.safeParse(body);
  if (xhr.status === 200 && result.success) return result.data;
  throw new Error(explainResponse(body));
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined; // ответила платформа, а не наш сервер
  }
}
