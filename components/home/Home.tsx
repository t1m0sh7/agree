"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Composer } from "@/components/home/Composer";
import { EntryNote } from "@/components/home/EntryNote";
import { Failure } from "@/components/home/Failure";
import { Title } from "@/components/home/Title";
import { Waiting } from "@/components/home/Waiting";
import { Fold } from "@/components/ui/Fold";
import { MeetingView } from "@/components/meeting/MeetingView";
import { today } from "@/lib/client/dates";
import { leave } from "@/lib/client/motion/leave";
import { requestSummary } from "@/lib/client/request-summary";
import { createMeeting } from "@/lib/client/store/meeting";
import { saveMeeting } from "@/lib/client/store/meetings";
import { MAX_TRANSCRIPT_LENGTH } from "@/lib/schema";
import "./home.css";

// Одно состояние на экран: новый запрос всегда убирает прошлый результат,
// поэтому после сбоя старое резюме не остается рядом с ошибкой.
type RequestState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; meetingId: string; source: string };

const EMPTY_MESSAGE = "Вставьте текст встречи, чтобы получить резюме";
const TOO_LONG_MESSAGE = `Текст слишком длинный. Сократите его до ${MAX_TRANSCRIPT_LENGTH.toLocaleString("ru-RU")} символов`;

const noSubscription = () => () => {};

export function Home() {
  const [text, setText] = useState("");
  const [showEmptyError, setShowEmptyError] = useState(false);
  const [request, setRequest] = useState<RequestState>({ status: "idle" });
  // «Сегодня» знает только браузер: на сервере другой часовой пояс.
  const defaultDate = useSyncExternalStore(noSubscription, today, () => "");
  const [chosenDate, setChosenDate] = useState("");
  const date = chosenDate || defaultDate;

  const inFlight = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const output = useRef<HTMLDivElement>(null);

  const isTooLong = text.length > MAX_TRANSCRIPT_LENGTH;
  const fieldError = isTooLong ? TOO_LONG_MESSAGE : showEmptyError ? EMPTY_MESSAGE : null;

  // Страница видна раньше, чем подключается React. Текст, вставленный за это время,
  // есть только в самом поле: забираем его в состояние, иначе он потеряется.
  useEffect(() => {
    if (input.current) setText(input.current.value);
  }, []);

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
      input.current?.focus();
      return;
    }

    // Нажатая кнопка сейчас заблокируется или исчезнет, и фокус пропал бы вместе с ней.
    if (fromButton) output.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);

    inFlight.current = true;
    setRequest({ status: "loading" });
    const outcome = await requestSummary(text, date);
    inFlight.current = false;

    if (!outcome.ok) return setRequest({ status: "error", message: outcome.message });
    const meeting = createMeeting(outcome.summary, text, date);
    void saveMeeting(meeting); // встреча видна сразу, о сбое записи хранилище сообщит само
    setRequest({ status: "success", meetingId: meeting.id, source: text });
  }

  async function startOver() {
    await leave(output.current?.children ?? []);
    setText("");
    setChosenDate("");
    setRequest({ status: "idle" });
    window.scrollTo(0, 0);
    input.current?.focus({ preventScroll: true });
  }

  return (
    <div className="home" data-status={request.status}>
      <Title visible={request.status === "idle"} />
      <div className="entry">
        <Composer
          text={text}
          error={fieldError}
          isLoading={request.status === "loading"}
          isCompact={request.status !== "idle"}
          inputRef={input}
          onTextChange={changeText}
          onSubmit={submit}
        />
        <Fold open={request.status === "idle" || request.status === "error"}>
          <EntryNote date={date} onDateChange={setChosenDate} />
        </Fold>
      </div>

      <div className="output" ref={output} tabIndex={-1}>
        {request.status === "error" ? (
          <Failure message={request.message} onRetry={() => submit(true)} />
        ) : null}
        {/* Обе области всегда на странице: появление текста внутри них читалка объявит один раз. */}
        <div role="status">
          {request.status === "loading" ? <Waiting textLength={text.length} /> : null}
        </div>
        <div aria-live="polite">
          {request.status === "success" ? (
            <>
              {request.source.trim() !== text.trim() ? (
                <p className="outdated arrive">
                  Текст в поле изменился. Этот результат относится к прошлой версии текста.
                </p>
              ) : null}
              <MeetingView meetingId={request.meetingId} />
              <button type="button" className="btn quiet start-over arrive" onClick={startOver}>
                <span className="tx">Разобрать другую встречу</span>
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
