"use client";

import { useEffect, useRef, useState } from "react";
import { ErrorMessage } from "@/components/ErrorMessage";
import { SummaryResult } from "@/components/SummaryResult";
import { TranscriptForm } from "@/components/TranscriptForm";
import { requestSummary } from "@/lib/client/request-summary";
import { MAX_TRANSCRIPT_LENGTH, type MeetingSummary } from "@/lib/schema";

// Одно состояние на экран: новый запрос всегда убирает прошлый результат,
// поэтому после сбоя старое резюме не остается рядом с ошибкой.
type RequestState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; summary: MeetingSummary; source: string };

const EMPTY_MESSAGE = "Вставьте текст встречи, чтобы получить резюме";
const TOO_LONG_MESSAGE = `Текст слишком длинный. Сократите его до ${MAX_TRANSCRIPT_LENGTH.toLocaleString("ru-RU")} символов`;

export function MeetingSummarizer() {
  const [text, setText] = useState("");
  const [showEmptyError, setShowEmptyError] = useState(false);
  const [request, setRequest] = useState<RequestState>({ status: "idle" });
  const inFlight = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);

  const isLoading = request.status === "loading";
  const isTooLong = text.length > MAX_TRANSCRIPT_LENGTH;
  const fieldError = isTooLong ? TOO_LONG_MESSAGE : showEmptyError ? EMPTY_MESSAGE : null;

  // Страница видна раньше, чем подключается React. Текст, вставленный за это время,
  // есть только в самом поле: забираем его в состояние, иначе он потеряется.
  useEffect(() => {
    if (textareaRef.current) setText(textareaRef.current.value);
  }, []);

  // На телефоне результат ниже экрана: показываем его, когда состояние сменилось.
  useEffect(() => {
    if (request.status !== "idle") outputRef.current?.scrollIntoView({ block: "nearest" });
  }, [request.status]);

  function changeText(value: string) {
    setText(value);
    setShowEmptyError(false);
  }

  async function submit(fromButton: boolean) {
    // ref меняется сразу, а disabled у кнопки только после рендера.
    if (inFlight.current) return;

    const isEmpty = text.trim() === "";
    if (isEmpty || isTooLong) {
      setShowEmptyError(isEmpty);
      if (request.status === "error") setRequest({ status: "idle" });
      textareaRef.current?.focus();
      return;
    }

    // Нажатая кнопка сейчас заблокируется или исчезнет, и фокус пропал бы вместе с ней.
    // Прокруткой занимается эффект выше.
    if (fromButton) outputRef.current?.focus({ preventScroll: true });

    inFlight.current = true;
    setRequest({ status: "loading" });
    const outcome = await requestSummary(text);
    inFlight.current = false;
    setRequest(
      outcome.ok
        ? { status: "success", summary: outcome.summary, source: text }
        : { status: "error", message: outcome.message },
    );
  }

  return (
    <div className="summarizer">
      <TranscriptForm
        text={text}
        error={fieldError}
        isLoading={isLoading}
        textareaRef={textareaRef}
        onTextChange={changeText}
        onSubmit={submit}
      />

      <div className={request.status === "idle" ? "output is-idle" : "output"} ref={outputRef} tabIndex={-1}>
        {request.status === "error" ? (
          <ErrorMessage message={request.message} onRetry={() => submit(true)} />
        ) : null}
        {/* Обе области всегда на странице: появление текста внутри них читалка объявит один раз. */}
        <div role="status">
          {isLoading ? (
            <p className="loading">
              <span className="loading-indicator" aria-hidden="true" />
              Обрабатываем текст встречи…
            </p>
          ) : null}
        </div>
        <div aria-live="polite">
          {request.status === "success" ? (
            <SummaryResult
              summary={request.summary}
              isOutdated={request.source.trim() !== text.trim()}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
