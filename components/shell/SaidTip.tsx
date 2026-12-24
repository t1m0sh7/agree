"use client";

import { useEffect, useRef } from "react";

/**
 * Одна подсказка на весь экран: слова, которыми срок назвали на встрече.
 * Показывает data-said у кнопки под курсором или в фокусе. Лежит поверх страницы, поэтому карточка ее не обрезает.
 */
export function SaidTip() {
  const tip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = tip.current!;
    const hide = () => element.classList.remove("on");

    function show(event: Event) {
      const target =
        event.target instanceof Element ? event.target.closest<HTMLElement>("[data-said]") : null;
      if (!target) return hide();
      element.textContent = target.dataset.said!;
      const { left, top, bottom, width } = target.getBoundingClientRect();
      const x = left + width / 2 - element.offsetWidth / 2;
      element.style.left = `${Math.max(8, Math.min(x, innerWidth - element.offsetWidth - 8))}px`;
      element.style.top = `${top > 60 ? top - element.offsetHeight - 8 : bottom + 8}px`;
      element.classList.add("on");
    }
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && hide();

    document.addEventListener("pointerover", show);
    document.addEventListener("focusin", show);
    document.addEventListener("focusout", hide);
    document.addEventListener("keydown", onKey);
    addEventListener("scroll", hide, { passive: true });
    return () => {
      document.removeEventListener("pointerover", show);
      document.removeEventListener("focusin", show);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("keydown", onKey);
      removeEventListener("scroll", hide);
    };
  }, []);

  return <div className="said-tip" ref={tip} aria-hidden="true" />;
}
