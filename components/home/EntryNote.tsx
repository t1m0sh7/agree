"use client";

import { session } from "@/lib/client/store/session";
import { useValue } from "@/lib/client/store/value";

type Props = { date: string; onDateChange: (date: string) => void };

/** Под полем: дата встречи, от которой считаются сроки, и что происходит с текстом. */
export function EntryNote({ date, onDateChange }: Props) {
  const isGuest = useValue(session).status !== "user";
  return (
    <div className="entry-note arrive">
      <label>
        Дата встречи
        <input
          type="date"
          value={date}
          min="2000-01-01"
          max="2099-12-31"
          onChange={(event) => onDateChange(event.target.value)}
        />
      </label>
      <p>
        Текст разбирает Claude, модель компании Anthropic. Встреча и задачи сохраняются{" "}
        {isGuest ? "только в этом браузере" : "в вашем аккаунте"}.
      </p>
    </div>
  );
}
