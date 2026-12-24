"use client";

import type { RefObject } from "react";
import { MAX_DAY, MIN_DAY } from "@/lib/client/dates";
import { useSession } from "@/lib/client/store/session";
import { isSupabaseEnabled } from "@/lib/supabase/enabled";

type Props = {
  date: string;
  hasError: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onDateChange: (date: string) => void;
};

/** Под полем: дата встречи, от которой считаются сроки, и что происходит с текстом. */
export function EntryNote({ date, hasError, inputRef, onDateChange }: Props) {
  const { status } = useSession();
  const isKnown = !isSupabaseEnabled || status !== "loading";
  return (
    <div className="entry-note arrive">
      <label>
        Дата встречи
        <input
          ref={inputRef}
          type="date"
          value={date}
          min={MIN_DAY}
          max={MAX_DAY}
          aria-invalid={hasError}
          aria-describedby={hasError ? "date-error" : undefined}
          onChange={(event) => onDateChange(event.target.value)}
        />
      </label>
      {hasError ? (
        <strong id="date-error" role="alert">
          Проверьте дату встречи
        </strong>
      ) : null}
      <p>
        Текст разбирает Claude, модель компании Anthropic.{" "}
        {/* Пока не ясно, вошел ли человек, место держим, но не обещаем лишнего. */}
        <span style={isKnown ? undefined : { visibility: "hidden" }}>
          Встреча и задачи сохраняются {status === "user" ? "в вашем аккаунте" : "только в этом браузере"}.
        </span>
      </p>
    </div>
  );
}
