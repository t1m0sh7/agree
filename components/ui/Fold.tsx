"use client";

import { useState, type ReactNode } from "react";

/**
 * Раскрытие на месте. Движение целиком в CSS (.fold в globals.css): ряд сетки растет от 0fr до 1fr,
 * высоту содержимого все время считает сам браузер. Прерванное движение, новое содержимое
 * или другая ширина окна не оставляют блок полуоткрытым: в JS нет высоты, которая могла бы устареть.
 */
export function Fold({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  // Закрытое содержимое убираем со страницы только после движения.
  const [isMounted, setIsMounted] = useState(open);
  if (open && !isMounted) setIsMounted(true);

  return (
    <div
      className="fold"
      id={id}
      data-open={open || undefined}
      inert={!open}
      onTransitionEnd={(event) => {
        const isOwn = event.target === event.currentTarget && event.propertyName === "grid-template-rows";
        if (isOwn && !open) setIsMounted(false);
      }}
    >
      <div>{isMounted ? children : null}</div>
    </div>
  );
}
