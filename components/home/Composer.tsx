import {
  useLayoutEffect,
  useState,
  ViewTransition,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { Icon } from "@/components/ui/Icon";
import { MAX_TRANSCRIPT_LENGTH } from "@/lib/schema";

const EXAMPLE_TEXT =
  "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";

const LINE = 26;
const PADDING = 31; // сверху и снизу внутри поля
const BUTTONS_ROW = 53;

type Props = {
  text: string;
  error: string | null;
  isLoading: boolean;
  /** Под полем уже есть ответ: показываем две строки текста. */
  isCompact: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onTextChange: (text: string) => void;
  onSubmit: (fromButton: boolean) => void;
};

/** Поле: узкая строка, пока пусто, и карточка по росту текста, когда он есть. */
export function Composer(props: Props) {
  const { text, error, isLoading, isCompact, inputRef, onTextChange, onSubmit } = props;
  const [isConfirming, setIsConfirming] = useState(false);
  const [height, setHeight] = useState<number>();

  // Высота по тексту. Само движение от старой высоты к новой делает transition в home.css.
  useLayoutEffect(() => {
    function measure() {
      const input = inputRef.current!;
      const rows = isCompact ? 2 : Math.max(3, Math.min(8, Math.floor(innerHeight / 110)));
      const { scrollTop } = input;
      input.style.height = "0";
      const needed = input.scrollHeight;
      const visible = Math.min(needed, rows * LINE + PADDING);
      input.style.height = `${visible}px`;
      input.scrollTop = scrollTop;
      // Плавная прокрутка страницы не трогает поле, только когда в нем есть что прокручивать.
      input.toggleAttribute("data-lenis-prevent", needed > visible + 1);
      setHeight(visible + BUTTONS_ROW);
    }
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, [text, isCompact, inputRef]);

  function insertExample() {
    setIsConfirming(false);
    onTextChange(EXAMPLE_TEXT);
    inputRef.current?.focus();
  }

  function requestExample() {
    const hasOwnText = text.trim() !== "" && text !== EXAMPLE_TEXT;
    if (hasOwnText) setIsConfirming(true);
    else insertExample();
  }

  function keepOwnText() {
    setIsConfirming(false);
    inputRef.current?.focus();
  }

  function submit(fromButton: boolean) {
    setIsConfirming(false);
    onSubmit(fromButton);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    if (!event.repeat) submit(false);
  }

  return (
    <>
      {/* То же имя у строки входа: после входа она перетекает в это поле (components/account) */}
      <ViewTransition name="composer" share="composer-morph" default="none">
        <div
          className={text ? "composer glass arrive is-open" : "composer glass arrive"}
          style={text ? { height } : undefined}
        >
          <div className="field">
            <label className="sr" htmlFor="transcript">
              Текст встречи
            </label>
            <textarea
              id="transcript"
              ref={inputRef}
              rows={1}
              value={text}
              placeholder="Вставьте расшифровку встречи"
              spellCheck={false}
              aria-invalid={error !== null}
              aria-describedby="transcript-error transcript-counter transcript-hint"
              onChange={(event) => {
                setIsConfirming(false);
                onTextChange(event.target.value);
              }}
              onKeyDown={handleKeyDown}
            />
          </div>

          <button
            type="button"
            className="btn quiet example"
            disabled={isLoading}
            onClick={requestExample}
          >
            <Icon name="samples" />
            <span className="tx">Вставить пример</span>
          </button>
          <p id="transcript-counter" className="count">
            {formatCount(text.length)} / {formatCount(MAX_TRANSCRIPT_LENGTH)}
            <span className="sr"> символов</span>
          </p>
          {/* Не submit в <form>: до подключения React браузер отправил бы форму сам,
            перезагрузил страницу и стер текст. */}
          <button
            type="button"
            className={isLoading ? "btn main run on" : "btn main run"}
            title="Ctrl+Enter или Cmd+Enter"
            disabled={isLoading}
            onClick={() => submit(true)}
          >
            <span className="swap">
              <span aria-hidden={isLoading}>Сделать резюме</span>
              <span aria-hidden={!isLoading}>
                <i className="ring" />
                Обрабатываем
              </span>
            </span>
          </button>
          <p id="transcript-hint" className="sr">
            Быстрый запуск: Ctrl+Enter или Cmd+Enter
          </p>
        </div>
      </ViewTransition>

      <div id="transcript-error" aria-live="polite">
        {error ? <p className="strip glass arrive">{error}</p> : null}
      </div>

      {isConfirming ? (
        <div className="strip glass arrive" role="group" aria-labelledby="example-question">
          <p id="example-question">Заменить введенный текст примером?</p>
          <div className="acts">
            <button type="button" className="btn quiet" onClick={insertExample}>
              Заменить
            </button>
            <button type="button" className="btn quiet" autoFocus onClick={keepOwnText}>
              Оставить мой текст
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

const formatCount = (value: number) => value.toLocaleString("ru-RU");
