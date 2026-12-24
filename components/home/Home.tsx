"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Composer } from "@/components/home/Composer";
import { EntryNote } from "@/components/home/EntryNote";
import { Failure } from "@/components/home/Failure";
import { Title } from "@/components/home/Title";
import { Waiting } from "@/components/home/Waiting";
import { Fold } from "@/components/ui/Fold";
import { MeetingView } from "@/components/meeting/MeetingView";
import { isMeetingDay, today } from "@/lib/client/dates";
import { leave } from "@/lib/client/motion/leave";
import { requestSummary } from "@/lib/client/request-summary";
import { clearDraft, draft } from "@/lib/client/store/draft";
import { createMeeting } from "@/lib/client/store/meeting";
import { saveMeeting } from "@/lib/client/store/meetings";
import { notify } from "@/lib/client/store/notice";
import type { Meeting } from "@/lib/client/store/types";
import { MAX_TRANSCRIPT_LENGTH, type ApiErrorCode } from "@/lib/schema";
import { isSupabaseEnabled } from "@/lib/supabase/enabled";
import "./home.css";

// Одно состояние на экран: новый запрос всегда убирает прошлый результат,
// поэтому после сбоя старое резюме не остается рядом с ошибкой.
type RequestState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string; code?: ApiErrorCode }
  | { status: "success"; meeting: Meeting; isUnsaved: boolean };

const EMPTY_MESSAGE = "Вставьте текст встречи, чтобы получить резюме";
const TOO_LONG_MESSAGE = `Текст слишком длинный. Сократите его до ${MAX_TRANSCRIPT_LENGTH.toLocaleString("ru-RU")} символов`;

const noSubscription = () => () => {};

export function Home() {
  const [text, setText] = useState(() => draft.get().text);
  const [showEmptyError, setShowEmptyError] = useState(false);
  const [request, setRequest] = useState<RequestState>({ status: "idle" });
  // «Сегодня» знает только браузер: на сервере другой часовой пояс.
  const defaultDate = useSyncExternalStore(noSubscription, today, () => "");
  const [chosenDate, setChosenDate] = useState(() => draft.get().date);
  const [showDateError, setShowDateError] = useState(false);
  const date = chosenDate ?? defaultDate;

  const inFlight = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const dateInput = useRef<HTMLInputElement>(null);
  const output = useRef<HTMLDivElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const isOnPage = useRef(true);

  const isTooLong = text.length > MAX_TRANSCRIPT_LENGTH;
  const fieldError = isTooLong ? TOO_LONG_MESSAGE : showEmptyError ? EMPTY_MESSAGE : null;

  // Страница видна раньше, чем подключается React. Текст, вставленный за это время,
  // есть только в самом поле: забираем его в состояние, иначе он потеряется.
  useEffect(() => {
    if (input.current) setText(input.current.value);
    isOnPage.current = true;
    return () => {
      isOnPage.current = false;
    };
  }, []);

  function changeText(value: string) {
    setText(value);
    setShowEmptyError(false);
    draft.set({ text: value, date: chosenDate });
  }

  function changeDate(value: string) {
    setChosenDate(value);
    setShowDateError(false);
    draft.set({ text, date: value });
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

    if (!isMeetingDay(date)) {
      setShowDateError(true);
      if (request.status !== "error") setRequest({ status: "idle" }); // иначе поле с датой свернуто
      dateInput.current?.focus();
      return;
    }

    // Нажатая кнопка сейчас заблокируется или исчезнет, и фокус пропал бы вместе с ней.
    if (fromButton) output.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);

    inFlight.current = true;
    setRequest({ status: "loading" });
    const outcome = await requestSummary(text, date);
    inFlight.current = false;

    if (!outcome.ok) {
      if (!isOnPage.current) notify("Встречу обработать не удалось. Текст ждет вас на главной");
      return setRequest({ status: "error", message: outcome.message, code: outcome.code });
    }
    await save(createMeeting(outcome.summary, text, date));
  }

  /** Разбор виден сразу. Не записался: остается на экране, и его можно сохранить еще раз. */
  async function save(meeting: Meeting) {
    setRequest({ status: "success", meeting, isUnsaved: false });
    const isSaved = await saveMeeting(meeting);
    if (!isSaved) return setRequest({ status: "success", meeting, isUnsaved: true });
    if (draft.get().text === meeting.transcript) clearDraft();
    if (!isOnPage.current) notify(`Готово: «${meeting.title}» в истории`);
  }

  async function startOver() {
    await leave(result.current?.children ?? []);
    clearDraft();
    setText("");
    setChosenDate(null);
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
          <EntryNote date={date} hasError={showDateError} inputRef={dateInput} onDateChange={changeDate} />
        </Fold>
      </div>

      <div className="output" ref={output} tabIndex={-1}>
        {request.status === "error" ? (
          <Failure
            message={request.message}
            onRetry={() => submit(true)}
            canSignIn={isSupabaseEnabled && request.code === "guest_limit"}
          />
        ) : null}
        <div role="status">
          {request.status === "loading" ? <Waiting textLength={text.length} /> : null}
        </div>
        {request.status === "success" ? (
          <div ref={result}>
            {request.meeting.transcript.trim() !== text.trim() ? (
              <p className="outdated arrive">
                Текст в поле изменился. Этот результат относится к прошлой версии текста.
              </p>
            ) : null}
            {request.isUnsaved ? (
              <div className="strip glass arrive" role="alert">
                <p>Встреча не сохранена, но итоги можно скопировать</p>
                <button type="button" className="btn main" onClick={() => save(request.meeting)}>
                  <span className="tx">Сохранить еще раз</span>
                </button>
              </div>
            ) : null}
            <MeetingView meeting={request.meeting} isLocked={request.isUnsaved} />
            <button type="button" className="btn quiet start-over arrive" onClick={startOver}>
              <span className="tx">Разобрать другую встречу</span>
            </button>
          </div>
        ) : null}
      </div>
      {/* Всегда на странице: так читалка объявит появление текста. Сам результат она прочитала бы целиком. */}
      <p className="sr" aria-live="polite">
        {request.status === "success" ? "Резюме готово" : ""}
      </p>
    </div>
  );
}
