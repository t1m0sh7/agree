import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  ViewTransition,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { Fold } from "@/components/ui/Fold";
import { Icon } from "@/components/ui/Icon";
import { ACCEPT } from "@/lib/client/read-file";
import { MAX_TRANSCRIPT_LENGTH } from "@/lib/schema";

const LINE = 26;
const PADDING = 17; // над текстом и под ним, как в home.css
const BUTTONS_ROW = 50;

type Props = {
  text: string;
  error: string | null;
  isLoading: boolean;
  /** Идет чтение файла: его текст заменит то, что в поле, поэтому править пока нельзя. */
  isReading: boolean;
  /** Под полем уже есть ответ: показываем две строки текста. */
  isCompact: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onTextChange: (text: string) => void;
  onFile: (file: File) => void;
  onSubmit: (fromButton: boolean) => void;
};

/** Поле: узкая строка, пока пусто, и карточка по росту текста, когда он есть. */
export function Composer(props: Props) {
  const { text, error, isLoading, isReading, isCompact, inputRef, onTextChange, onFile, onSubmit } = props;
  const isBusy = isLoading || isReading;
  const isDropping = useFileDrop((file) => isBusy || onFile(file));
  const picker = useRef<HTMLInputElement>(null);
  const [height, setHeight] = useState<number>();

  // Высота по тексту. Само движение от старой высоты к новой делает transition в home.css.
  useLayoutEffect(() => {
    function measure() {
      const input = inputRef.current!;
      const rows = isCompact ? 2 : Math.max(3, Math.min(8, Math.floor(innerHeight / 110)));
      const { scrollTop } = input;
      input.style.height = "0";
      const needed = input.scrollHeight;
      const full = rows * LINE + PADDING * 2;
      const isLong = needed > full + 1;
      // Длинный текст обрываем ровно под последней целой строкой: в нижний отступ заглядывала бы половина следующей.
      input.style.height = `${isLong ? full - PADDING : needed}px`;
      input.scrollTop = scrollTop;
      // Плавная прокрутка страницы не трогает поле, только когда в нем есть что прокручивать.
      input.toggleAttribute("data-lenis-prevent", isLong);
      setHeight(Math.min(needed, full) + BUTTONS_ROW);
    }
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, [text, isCompact, inputRef]);

  // Сжатое поле показывает начало текста, где бы ни стоял курсор.
  useLayoutEffect(() => {
    if (isCompact) inputRef.current!.scrollTop = 0;
  }, [isCompact, inputRef]);

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    if (!event.repeat) onSubmit(false);
  }

  return (
    <>
      {/* То же имя у строки входа: после входа она перетекает в это поле (components/account) */}
      <ViewTransition name="composer" share="composer-morph" default="none">
        <div
          className={text ? "composer glass arrive is-open" : "composer glass arrive"}
          style={text ? { height } : undefined}
          data-drop={isDropping || undefined}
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
              placeholder="Вставьте текст встречи"
              spellCheck={false}
              readOnly={isReading}
              aria-invalid={error !== null}
              aria-describedby="transcript-error transcript-counter transcript-hint"
              onChange={(event) => onTextChange(event.target.value)}
              onKeyDown={handleKeyDown}
            />
          </div>

          <button
            type="button"
            className="btn quiet round attach"
            aria-label="Приложить файл"
            title={`Приложить файл: ${ACCEPT.replaceAll(",", ", ")}`}
            disabled={isBusy}
            onClick={() => picker.current!.click()}
          >
            <Icon name="clip" />
          </button>
          <input
            ref={picker}
            type="file"
            hidden
            accept={ACCEPT}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = ""; // чтобы тот же файл можно было выбрать еще раз
              if (file) onFile(file);
            }}
          />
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
            disabled={isBusy}
            onClick={() => onSubmit(true)}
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
        <Fold open={error !== null}>
          <p className="strip glass">{error}</p>
        </Fold>
      </div>
    </>
  );
}

const formatCount = (value: number) => value.toLocaleString("ru-RU");

/** Файл можно бросить в любое место страницы: мимо поля браузер открыл бы его вместо нее, и текст пропал бы. */
function useFileDrop(onFile: (file: File) => void): boolean {
  const [isOver, setIsOver] = useState(false);
  const drop = useEffectEvent(onFile);

  useEffect(() => {
    const listeners = new AbortController();
    const on = (name: "dragover" | "dragleave" | "drop", handle: (event: DragEvent) => void) =>
      addEventListener(
        name,
        (event) => event.dataTransfer?.types.includes("Files") && handle(event), // выделенный текст тащат как обычно
        { signal: listeners.signal },
      );
    on("dragover", (event) => {
      event.preventDefault();
      setIsOver(true);
    });
    on("dragleave", (event) => event.relatedTarget === null && setIsOver(false)); // вышли за край окна
    on("drop", (event) => {
      event.preventDefault();
      setIsOver(false);
      const file = event.dataTransfer!.files[0];
      if (file) drop(file);
    });
    return () => listeners.abort();
  }, []);

  return isOver;
}
