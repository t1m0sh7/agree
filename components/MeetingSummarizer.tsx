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

  // На телефоне результат ниже экрана: показываем его, когда состояние сменилось.
  useEffect(() => {
    if (request.status !== "idle") outputRef.current?.scrollIntoView({ block: "nearest" });
  }, [request.status]);

  function changeText(value: string) {
    setText(value);
    setShowEmptyError(false);
  }

  async function submit() {
    // ref меняется сразу, а disabled у кнопки только после рендера.
    if (inFlight.current) return;

    const isEmpty = text.trim() === "";
    if (isEmpty || isTooLong) {
      setShowEmptyError(isEmpty);
      if (request.status === "error") setRequest({ status: "idle" });
      textareaRef.current?.focus();
      return;
    }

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

  function retry() {
    // Кнопка «Повторить» сейчас исчезнет, фокус не должен потеряться вместе с ней.
    outputRef.current?.focus();
    void submit();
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

      <div className="output" ref={outputRef} tabIndex={-1} aria-busy={isLoading}>
        {request.status === "error" ? (
          <ErrorMessage message={request.message} onRetry={retry} />
        ) : null}
        <div aria-live="polite">
          {isLoading ? (
            <p className="loading" role="status">
              <span className="loading-indicator" aria-hidden="true" />
              Обрабатываем текст встречи…
            </p>
          ) : null}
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
