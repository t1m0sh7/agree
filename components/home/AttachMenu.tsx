import { useEffect, useEffectEvent, useRef, useState, type RefObject, type ToggleEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { plural } from "@/lib/client/plural";
import { ACCEPT, AUDIO_NAMES, isAudioEnabled, MAX_AUDIO_MB } from "@/lib/client/read-file";
import { useSession } from "@/lib/client/store/session";
import { MAX_TRANSCRIPT_LENGTH } from "@/lib/schema";

type Props = {
  panelRef: RefObject<HTMLDivElement | null>;
  disabled: boolean;
  isDropping: boolean;
  audioPerDay: number;
  onFile: (file: File) => void;
};

/**
 * Скрепка и меню, которое из нее раскрывается. Как и у календаря, повторное нажатие, нажатие мимо и Esc
 * закрывают его силами браузера (popover), и открыто всегда что-то одно. Прокрутку закрываем сами.
 */
export function AttachMenu({ panelRef, disabled, isDropping, audioPerDay, onFile }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const isUser = useSession().status === "user";
  const close = useEffectEvent(() => panelRef.current!.hidePopover());
  const putInPlace = useEffectEvent(() => place(button.current!, panelRef.current!));

  function prepare(event: ToggleEvent<HTMLDivElement>) {
    if (event.newState !== "open") return;
    // В Safari нажатие мышью не ставит фокус на кнопку, и после Esc ему некуда было бы вернуться.
    button.current!.focus({ preventScroll: true });
    // Высоту меню видно, только когда оно уже на странице. Кадр еще не нарисован, прыжка не будет.
    requestAnimationFrame(() => place(button.current!, panelRef.current!));
  }

  useEffect(() => {
    if (!isOpen) return;
    const listeners = new AbortController();
    const options = { signal: listeners.signal, passive: true };
    // Страницу двигает и сам браузер, когда прячет клавиатуру телефона. Закрываем, только если листал человек.
    let isByHand = false;
    const onHand = () => (isByHand = true);
    addEventListener("wheel", onHand, options);
    addEventListener("touchmove", onHand, options);
    addEventListener("keydown", ({ key }) => SCROLL_KEYS.includes(key) && onHand(), options);
    addEventListener("scroll", () => isByHand && close(), options);
    addEventListener("resize", () => putInPlace(), options);
    return () => listeners.abort();
  }, [isOpen]);

  // Разбор запустили с клавиатуры, не закрыв меню
  useEffect(() => {
    if (disabled) close();
  }, [disabled]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="btn quiet round attach"
        popoverTarget="attach-menu"
        aria-label="Приложить файл"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        disabled={disabled}
      >
        <Icon name="clip" />
      </button>
      <div
        ref={panelRef}
        id="attach-menu"
        className="attach-menu glass"
        popover="auto"
        role="dialog"
        aria-label="Приложить файл"
        data-drop={isDropping || undefined}
        onBeforeToggle={prepare}
        onToggle={(event) => {
          setIsOpen(event.newState === "open");
          if (event.newState === "open") choose.current!.focus({ preventScroll: true });
        }}
      >
        <div className="drop-zone">
          <p>Перетащите файл сюда</p>
          <button ref={choose} type="button" className="btn main" onClick={() => picker.current!.click()}>
            Выбрать файл
          </button>
        </div>
        <dl>
          <div>
            <dt>Текст</dt>
            <dd>.txt до {MAX_TRANSCRIPT_LENGTH.toLocaleString("ru-RU")} символов</dd>
          </div>
          {isAudioEnabled ? (
            <div>
              <dt>Аудио</dt>
              <dd>
                {AUDIO_NAMES}
                <br />
                до {MAX_AUDIO_MB}&nbsp;МБ, {plural(audioPerDay, "файл", "файла", "файлов")} в&nbsp;день
                {isUser ? null : (
                  <>
                    <br />
                    только после входа
                  </>
                )}
              </dd>
            </div>
          ) : null}
        </dl>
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
      </div>
    </>
  );
}

const SCROLL_KEYS = [" ", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"];
const GAP = 8;

/** Где элемент встанет, когда его предок доедет: при открытии страницы поле и меню сайта еще въезжают. */
function restRect(element: Element, moving: Element) {
  const { x, y, width, height } = element.getBoundingClientRect();
  const shift = new DOMMatrix(getComputedStyle(moving).transform).m42;
  return new DOMRect(x, y - shift, width, height);
}

/** Под скрепкой, а если снизу тесно, над ней. Тесно везде: поверх нее. Меню сайта внизу не закрываем. */
function place(button: HTMLElement, panel: HTMLElement) {
  const composer = button.parentElement!;
  const clip = restRect(button, composer);
  const menu = document.querySelector(".menu")!;
  const first = GAP + parseFloat(getComputedStyle(document.body).paddingTop); // ниже часов iPhone
  const last = restRect(menu.querySelector(".menu-glass")!, menu).top - GAP;
  panel.style.maxHeight = `${last - first}px`;
  const { offsetWidth: width, offsetHeight: height } = panel;

  const field = composer.getBoundingClientRect(); // по бокам не выходит за поле
  const middle = clip.left + clip.width / 2;
  const x = Math.max(field.left, Math.min(middle - width / 2, field.right - width));
  const isBelow = clip.bottom + GAP + height <= last || clip.top - GAP - height < first;
  const wanted = isBelow ? clip.bottom + GAP : clip.top - GAP - height;
  const y = Math.max(first, Math.min(wanted, last - height));

  panel.style.left = `${x}px`;
  panel.style.top = `${scrollY + y}px`;
  panel.style.transformOrigin = `${middle - x}px ${isBelow ? "0" : "100%"}`; // растет из скрепки
}
