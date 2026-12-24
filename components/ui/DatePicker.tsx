"use client";

import { useRef, useState, type KeyboardEvent, type ToggleEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { addDays, addMonths, monthDays, monthTitle, parseDay } from "@/components/ui/calendar-days";
import { formatDay, today } from "@/lib/client/dates";
import "./date-picker.css";

const WEEK = [
  ["Пн", "понедельник"],
  ["Вт", "вторник"],
  ["Ср", "среда"],
  ["Чт", "четверг"],
  ["Пт", "пятница"],
  ["Сб", "суббота"],
  ["Вс", "воскресенье"],
];

type Props = {
  id?: string;
  label: string;
  /** YYYY-MM-DD или пусто */
  value: string;
  min: string;
  max: string;
  invalid?: boolean;
  /** Можно оставить без даты: в календаре есть «Убрать дату», onChange получит "" */
  isOptional?: boolean;
  onChange: (value: string) => void;
};

/**
 * Дата: кнопка и календарь под ней. Открыть, закрыть вторым нажатием, по Esc и нажатием
 * снаружи умеет сам браузер (popover), он же рисует панель поверх страницы, и ее ничто не обрезает.
 */
export function DatePicker({
  id = "date",
  label,
  value,
  min,
  max,
  invalid = false,
  isOptional = false,
  onChange,
}: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [day, setDay] = useState(value); // день, на котором стоит фокус; его месяц и показан
  const [typed, setTyped] = useState("");
  const [isTypedWrong, setIsTypedWrong] = useState(false);
  const [direction, setDirection] = useState(1);
  const shown = day || value || min;

  function prepare(event: ToggleEvent<HTMLDivElement>) {
    if (event.newState !== "open") return;
    setDay(value || today());
    setTyped(value.split("-").reverse().join("."));
    setIsTypedWrong(false);

    // В Safari нажатие мышью не ставит фокус на кнопку, и после Esc ему некуда было бы вернуться.
    button.current!.focus({ preventScroll: true });
    place(button.current!, panel.current!);
  }

  const focusDay = (options?: FocusOptions) =>
    panel.current!.querySelector<HTMLElement>("[tabindex='0']")?.focus(options);

  function show(next: string) {
    const allowed = next < min ? min : next > max ? max : next;
    setDirection(allowed < shown ? -1 : 1);
    setDay(allowed);
  }

  function choose(next: string) {
    onChange(next);
    panel.current!.hidePopover();
  }

  function type(text: string) {
    setTyped(text);
    setIsTypedWrong(false);
    if (isOptional && text.trim() === "") onChange("");
    const next = parseDay(text);
    if (next && next >= min && next <= max) {
      show(next);
      onChange(next);
    }
  }

  function finishTyping(event: KeyboardEvent) {
    if (event.key !== "Enter") return;
    event.preventDefault(); // иначе тот же Enter нажмет кнопку, на которую вернулся фокус
    const next = parseDay(typed);
    const isLeftEmpty = isOptional && typed.trim() === "";
    if (isLeftEmpty || (next && next >= min && next <= max)) panel.current!.hidePopover();
    else setIsTypedWrong(true);
  }

  function move(event: KeyboardEvent) {
    const weekday = (new Date(shown).getUTCDay() + 6) % 7;
    const next = {
      ArrowLeft: () => addDays(shown, -1),
      ArrowRight: () => addDays(shown, 1),
      ArrowUp: () => addDays(shown, -7),
      ArrowDown: () => addDays(shown, 7),
      Home: () => addDays(shown, -weekday),
      End: () => addDays(shown, 6 - weekday),
      PageUp: () => addMonths(shown, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(shown, event.shiftKey ? 12 : 1),
    }[event.key];
    if (!next) return;
    event.preventDefault();
    show(next());
    // Новый день уже на странице. Рамку просим явно: после открытия мышью Firefox ее не рисует.
    requestAnimationFrame(() => focusDay({ focusVisible: true }));
  }

  const month = shown.slice(0, 7);
  const days = monthDays(month);
  return (
    <>
      <button
        ref={button}
        id={id}
        type="button"
        className="btn date-button"
        popoverTarget={`${id}-panel`}
        aria-haspopup="dialog"
        data-invalid={invalid || undefined}
      >
        <Icon name="calendar" />
        <span>{label}</span>
        <b>{value ? formatDay(value) : "не выбрана"}</b>
      </button>

      <div
        ref={panel}
        id={`${id}-panel`}
        className="calendar glass"
        popover="auto"
        data-lenis-prevent // колесо над календарем крутит его, а не страницу
        role="dialog"
        aria-label={`Выбор даты: ${label}`}
        onBeforeToggle={prepare}
        onToggle={(event) => event.newState === "open" && focusDay()}
      >
        <div className="calendar-top">
          <input
            className="calendar-input"
            inputMode="numeric"
            autoComplete="off"
            placeholder="ДД.ММ.ГГГГ"
            aria-label="Дата: день, месяц, год"
            aria-invalid={isTypedWrong}
            value={typed}
            onChange={(event) => type(event.target.value)}
            onKeyDown={finishTyping}
          />
          {isOptional && value ? (
            <button type="button" className="btn quiet" onClick={() => choose("")}>
              Убрать дату
            </button>
          ) : null}
        </div>
        <div className="calendar-head">
          <button
            type="button"
            className="btn quiet round"
            aria-label="Предыдущий месяц"
            disabled={month <= min.slice(0, 7)}
            onClick={() => show(addMonths(shown, -1))}
          >
            <Icon name="prev" />
          </button>
          <p aria-live="polite">{monthTitle(month)}</p>
          <button
            type="button"
            className="btn quiet round"
            aria-label="Следующий месяц"
            disabled={month >= max.slice(0, 7)}
            onClick={() => show(addMonths(shown, 1))}
          >
            <Icon name="next" />
          </button>
        </div>
        <table role="grid" aria-label={monthTitle(month)} onKeyDown={move}>
          <thead>
            <tr>
              {WEEK.map(([short, full]) => (
                <th key={short} scope="col" abbr={full}>
                  {short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody key={month} data-direction={direction}>
            {[0, 7, 14, 21, 28, 35].map((start) => (
              <tr key={start}>
                {days.slice(start, start + 7).map((item) => (
                  <td key={item} aria-selected={item === value}>
                    <button
                      type="button"
                      tabIndex={item === shown ? 0 : -1}
                      disabled={item < min || item > max}
                      aria-label={formatDay(item)}
                      aria-current={item === today() ? "date" : undefined}
                      data-other={item.startsWith(month) ? undefined : ""}
                      onClick={() => choose(item)}
                    >
                      {Number(item.slice(8))}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

const GAP = 8;
const CELL = 40; // высота дня
const MIN_CELL = 30;
const HEIGHT = 376; // весь календарь при обычной высоте дня

/** По центру под кнопкой, а если снизу тесно, над ней. Тесно везде: дни ниже, но панель вся в окне. */
function place(button: HTMLElement, panel: HTMLElement) {
  const { left, width, top, bottom } = button.getBoundingClientRect();
  const below = innerHeight - bottom - GAP * 2;
  const above = top - GAP * 2;
  const isBelow = below >= HEIGHT || below >= above;
  const missing = Math.max(0, HEIGHT - Math.max(isBelow ? below : above, 0));
  const cell = Math.max(MIN_CELL, Math.floor(CELL - missing / 6));
  // Не влезло и так: сдвигаем поверх кнопки, а на совсем низком экране панель прокручивается.
  const height = Math.min(HEIGHT - (CELL - cell) * 6, innerHeight - GAP * 2);
  const wanted = isBelow ? bottom + GAP : top - GAP - height;
  const y = Math.max(GAP, Math.min(wanted, innerHeight - GAP - height));

  panel.style.left = `${left + width / 2}px`;
  panel.style.top = `${scrollY + y}px`;
  panel.style.transformOrigin = isBelow ? "top" : "bottom";
  panel.style.setProperty("--cell", `${cell}px`);
}
