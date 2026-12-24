"use client";

import { useLayoutEffect, useRef } from "react";

type Props = {
  label: string;
  items: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
};

/**
 * Фильтр одной строкой. Светлая пилюля это копия строки в обратных цветах, видимая через окно:
 * едет окно, поэтому буквы меняют цвет ровно по его краю.
 */
export function Chips({ label, items, value, onChange }: Props) {
  const row = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLDivElement>(null);
  const last = useRef<number | null>(null);

  useLayoutEffect(() => {
    const box = row.current!;
    const active = box.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!active) return;
    const { offsetLeft: left, offsetWidth: width } = active;
    const { classList, style } = pill.current!;
    classList.toggle("still", last.current === null);
    classList.toggle("fwd", left > (last.current ?? 0)); // передний край быстрее заднего
    last.current = left;
    style.setProperty("--p0", `${left}px`);
    style.setProperty("--p1", `${box.offsetWidth - left - width}px`);
    const scroller = box.parentElement!;
    scroller.scrollTo({ left: left - (scroller.clientWidth - width) / 2, behavior: "smooth" });
  }, [value, items]);

  return (
    <div className="chips-w glass arrive">
      <div className="chips-s">
        <div className="chips" ref={row} role="group" aria-label={label}>
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === value}
              onClick={() => onChange(item.id)}
            >
              {item.label}
            </button>
          ))}
          <div className="pill still" ref={pill} aria-hidden="true" inert>
            {items.map((item) => (
              <button key={item.id} type="button" tabIndex={-1}>
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
