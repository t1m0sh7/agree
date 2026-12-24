"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Composer } from "@/components/home/Composer";
import { EntryNote } from "@/components/home/EntryNote";
import { Failure } from "@/components/home/Failure";
import { SourceNote } from "@/components/home/SourceNote";
import { Title } from "@/components/home/Title";
import { Waiting } from "@/components/home/Waiting";
import { MeetingView } from "@/components/meeting/MeetingView";
import { Fold } from "@/components/ui/Fold";
import { today } from "@/lib/client/dates";
import { EXAMPLE_TEXT } from "@/lib/client/example";
import { analysis, analyze, leaveAnalysis, resetAnalysis, save } from "@/lib/client/store/analysis";
import { draft } from "@/lib/client/store/draft";
import { keepUnfinished } from "@/lib/client/store/unfinished";
import { useValue } from "@/lib/client/store/value";
import { MAX_TRANSCRIPT_LENGTH } from "@/lib/schema";
import { isSupabaseEnabled } from "@/lib/supabase/enabled";
import { useSource } from "./use-source";
import "./home.css";

const EMPTY_MESSAGE = "Вставьте текст встречи, чтобы получить резюме";
const TOO_LONG_MESSAGE = `Текст слишком длинный. Сократите его до ${MAX_TRANSCRIPT_LENGTH.toLocaleString("ru-RU")} символов`;

const noSubscription = () => () => {};

export function Home({ audioPerDay }: { audioPerDay: number }) {
  const { text, date: chosenDate } = useValue(draft);
  const request = useValue(analysis);
  const [showEmptyError, setShowEmptyError] = useState(false);
  // «Сегодня» знает только браузер: на сервере другой часовой пояс.
  const defaultDate = useSyncExternalStore(noSubscription, today, () => "");
  const date = chosenDate ?? defaultDate;
  const { source, attach, cancel, insertExample } = useSource((value) => {
    changeText(value);
    input.current?.focus();
  });

  const input = useRef<HTMLTextAreaElement>(null);
  const output = useRef<HTMLDivElement>(null);

  const isLoading = request.status === "loading";
  const isReading = source.status === "reading";
  const isTooLong = text.length > MAX_TRANSCRIPT_LENGTH;
  const fieldError = isTooLong ? TOO_LONG_MESSAGE : showEmptyError ? EMPTY_MESSAGE : null;

  // Страница видна раньше, чем подключается React. Текст, вставленный за это время,
  // есть только в самом поле: забираем его в состояние, иначе он потеряется.
  useEffect(() => {
    const typed = input.current?.value;
    if (typed) draft.set({ ...draft.get(), text: typed });
    void keepUnfinished();
    return leaveAnalysis;
  }, []);

  function changeText(value: string) {
    draft.set({ ...draft.get(), text: value }); // дату могли выбрать, пока читался файл
    setShowEmptyError(false);
  }

  function submit(fromButton: boolean) {
    if (isLoading || isReading) return;
    if (source.status !== "idle") cancel();

    const isEmpty = text.trim() === "";
    if (isEmpty || isTooLong) {
      setShowEmptyError(isEmpty);
      if (request.status === "error") leaveAnalysis();
      input.current?.focus();
      return;
    }

    // Нажатая кнопка сейчас заблокируется или исчезнет, и фокус пропал бы вместе с ней.
    if (fromButton) output.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    void analyze(text, date);
  }

  function discard() {
    resetAnalysis();
    input.current?.focus();
  }

  return (
    <div className="home" data-status={request.status}>
      <Title visible={request.status === "idle"} />
      <div className="entry">
        <Composer
          text={text}
          error={fieldError}
          isLoading={isLoading}
          isReading={isReading}
          isCompact={isLoading || request.status === "error"}
          inputRef={input}
          onTextChange={(value) => {
            if (source.status !== "idle") cancel();
            changeText(value);
          }}
          audioPerDay={audioPerDay}
          onFile={attach}
          onSubmit={submit}
        />
        <Fold open={source.status !== "idle"}>
          <SourceNote source={source} onCancel={cancel} />
        </Fold>
        <Fold open={!isLoading}>
          <EntryNote
            date={date}
            isDateWrong={request.status === "error" && request.code === "invalid_meeting_date"}
            onDateChange={(value) => draft.set({ ...draft.get(), date: value })}
            hasExample={request.status !== "success"}
            isExampleOff={isReading}
            onExample={insertExample}
          />
        </Fold>
      </div>

      <div className="output" ref={output} tabIndex={-1}>
        <Fold open={request.status === "error"}>
          {request.status === "error" ? (
            <Failure
              message={request.message}
              onRetry={() => submit(true)}
              canSignIn={isSupabaseEnabled && request.code === "guest_limit"}
            />
          ) : null}
        </Fold>
        <div role="status">{isLoading ? <Waiting textLength={text.length} /> : null}</div>
        {request.status === "success" ? (
          <div>
            <Fold open={request.saving === "failed"}>
              <div className="strip glass" role="alert">
                <p>Встреча не сохранена, но резюме можно скопировать</p>
                <div className="acts">
                  <button type="button" className="btn quiet" onClick={discard}>
                    <span className="tx">Не сохранять</span>
                  </button>
                  <button type="button" className="btn main" onClick={() => save(request.meeting)}>
                    <span className="tx">Сохранить еще раз</span>
                  </button>
                </div>
              </div>
            </Fold>
            {request.meeting.transcript === EXAMPLE_TEXT ? (
              <p className="example-note arrive">Это пример с готовым ответом. Попытка не потрачена</p>
            ) : null}
            <MeetingView key={request.meeting.id} meeting={request.meeting} isLocked={request.saving === "failed"} />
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
