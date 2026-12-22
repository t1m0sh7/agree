import { useState, type KeyboardEvent, type RefObject } from "react";
import { MAX_TRANSCRIPT_LENGTH } from "@/lib/schema";

const EXAMPLE_TEXT =
  "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";

type Props = {
  text: string;
  error: string | null;
  isLoading: boolean;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onTextChange: (text: string) => void;
  onSubmit: (fromButton: boolean) => void;
};

export function TranscriptForm({
  text,
  error,
  isLoading,
  textareaRef,
  onTextChange,
  onSubmit,
}: Props) {
  const [isConfirmingExample, setIsConfirmingExample] = useState(false);

  function insertExample() {
    setIsConfirmingExample(false);
    onTextChange(EXAMPLE_TEXT);
    textareaRef.current?.focus();
  }

  function requestExample() {
    const hasOwnText = text.trim() !== "" && text !== EXAMPLE_TEXT;
    if (hasOwnText) setIsConfirmingExample(true);
    else insertExample();
  }

  function keepOwnText() {
    setIsConfirmingExample(false);
    textareaRef.current?.focus();
  }

  function submit(fromButton: boolean) {
    setIsConfirmingExample(false);
    onSubmit(fromButton);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    if (!event.repeat) submit(false);
  }

  return (
    <div className="transcript-form">
      <label className="field-label" htmlFor="transcript">
        Текст встречи
      </label>
      <textarea
        id="transcript"
        className="field-input"
        ref={textareaRef}
        rows={10}
        value={text}
        placeholder="Вставьте сюда расшифровку разговора"
        aria-invalid={error !== null}
        aria-describedby="transcript-error transcript-counter transcript-hint"
        onChange={(event) => {
          setIsConfirmingExample(false);
          onTextChange(event.target.value);
        }}
        onKeyDown={handleKeyDown}
      />
      <div className="field-meta">
        <p id="transcript-error" className="field-error" aria-live="polite">
          {error}
        </p>
        <p
          id="transcript-counter"
          className={
            text.length > MAX_TRANSCRIPT_LENGTH ? "field-counter is-over-limit" : "field-counter"
          }
        >
          {formatCount(text.length)} / {formatCount(MAX_TRANSCRIPT_LENGTH)}
          <span className="visually-hidden"> символов</span>
        </p>
      </div>

      {isConfirmingExample ? (
        <div className="example-confirm" role="group" aria-labelledby="example-question">
          <p id="example-question" className="example-question">
            Заменить введенный текст примером?
          </p>
          <button type="button" className="button" onClick={insertExample}>
            Заменить
          </button>
          <button type="button" className="button" autoFocus onClick={keepOwnText}>
            Оставить мой текст
          </button>
        </div>
      ) : null}

      <div className="form-actions">
        {/* Не submit в <form>: до подключения React браузер отправил бы форму сам,
            перезагрузил страницу и стер текст. */}
        <button
          type="button"
          className="button button-primary"
          disabled={isLoading}
          onClick={() => submit(true)}
        >
          Сделать резюме
        </button>
        <button type="button" className="button" disabled={isLoading} onClick={requestExample}>
          Вставить пример
        </button>
        <p id="transcript-hint" className="form-hint">
          Быстрый запуск: Ctrl+Enter или Cmd+Enter
        </p>
      </div>
    </div>
  );
}

function formatCount(value: number): string {
  return value.toLocaleString("ru-RU");
}
