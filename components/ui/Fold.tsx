"use client";

import { memo, useState, type ReactNode } from "react";

/**
 * Раскрытие на месте. Движение целиком в CSS (.fold в app/styles/motion.css): ряд сетки растет от 0fr до 1fr,
 * высоту содержимого все время считает сам браузер. Прерванное движение, новое содержимое
 * или другая ширина окна не оставляют блок полуоткрытым: в JS нет высоты, которая могла бы устареть.
 * Два блока подряд, один открыт, другой закрыт, плавно меняют одно содержимое на другое.
 */
export function Fold({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  const [wasOpen, setWasOpen] = useState(open);
  const [isMounted, setIsMounted] = useState(open); // закрытое содержимое убираем только после движения
  const [turn, setTurn] = useState(0); // каждое открытие начинается с чистого содержимого
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setIsMounted(true);
      setTurn(turn + 1);
    }
  }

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
      <div>
        {isMounted ? (
          <Kept key={turn} open={open}>
            {children}
          </Kept>
        ) : null}
      </div>
    </div>
  );
}

/** Пока блок сворачивается, в нем остается то, что было: иначе он опустел бы раньше, чем закрылся. */
export const Kept = memo(
  function Kept({ children }: { open: boolean; children: ReactNode }) {
    return children;
  },
  (_, next) => !next.open,
);
