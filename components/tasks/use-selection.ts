"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

type Options = {
  ids: string[]; // карточки на экране сверху вниз
  isAlwaysOn?: boolean; // в корзине выделять можно сразу
  onDelete: () => void;
};

/** Выделение карточек: нажатие, Shift для диапазона, Ctrl+A, Delete, стрелки и Escape. */
export function useSelection({ ids, isAlwaysOn = false, onDelete }: Options) {
  const [isActive, setIsActive] = useState(isAlwaysOn);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const anchor = useRef<string | null>(null);

  // Карточка ушла с экрана: она больше не выбрана.
  const picked = isActive ? ids.filter((id) => chosen.has(id)) : [];
  const isAll = ids.length > 0 && picked.length === ids.length;

  function clear() {
    setChosen(new Set());
    anchor.current = null;
  }

  function stop() {
    clear();
    setIsActive(isAlwaysOn);
  }

  function toggle(id: string, range: boolean) {
    const from = anchor.current === null ? -1 : ids.indexOf(anchor.current);
    const next = new Set(picked);
    if (range && from >= 0) {
      const to = ids.indexOf(id);
      ids.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((item) => next.add(item));
    } else if (!next.delete(id)) {
      next.add(id);
    }
    anchor.current = id;
    setChosen(next);
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (target.matches("input, textarea") || document.querySelector("dialog[open]")) return;
    if (event.key === "Escape") stop();
    if (event.key === "Delete" && picked.length > 0) onDelete();
    if ((event.ctrlKey || event.metaKey) && event.code === "KeyA") {
      event.preventDefault();
      setChosen(new Set(ids));
    }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && target.matches(".pick")) {
      event.preventDefault();
      const card = target.closest("li");
      const near = event.key === "ArrowDown" ? card?.nextElementSibling : card?.previousElementSibling;
      near?.querySelector<HTMLElement>(".pick")?.focus();
    }
  });

  useEffect(() => {
    if (!isActive) return;
    const listener = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", listener);
    return () => removeEventListener("keydown", listener);
  }, [isActive]);

  return {
    isActive,
    picked,
    isAll,
    start: () => setIsActive(true),
    stop,
    clear,
    toggleAll: () => setChosen(new Set(isAll ? [] : ids)),
    forCard: (id: string) => ({
      active: isActive,
      picked: picked.includes(id),
      onToggle: (range: boolean) => toggle(id, range),
    }),
  };
}

/** Карточки уходят, и фокус пропал бы вместе с ними: переводим его на следующую. */
export function focusAfter(ids: string[], gone: string[], control: string, fallback: string) {
  const last = ids.findLastIndex((id) => gone.includes(id));
  const rest = (list: string[]) => list.filter((id) => !gone.includes(id));
  const next = rest(ids.slice(last + 1))[0] ?? rest(ids).at(-1);
  requestAnimationFrame(() => {
    const target = next ? `[data-key="${next}"] ${control}` : fallback;
    document.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  });
}
