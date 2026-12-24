"use client";

import { useLayoutEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { deckPlace } from "@/components/shell/deck-store";
import { useValue } from "@/lib/client/store/value";

/** Панель действий: пока компонент на странице, меню внизу раскрыто в эти кнопки. */
export function Deck({ label, children }: { label: string; children: ReactNode }) {
  const place = useValue(deckPlace);

  useLayoutEffect(() => {
    if (!place) return;
    place.dock.openDeck();
    return () => place.dock.closeDeck();
  }, [place]);

  if (!place) return null;
  return createPortal(
    <div className="menu-deck-row" role="toolbar" aria-label={label}>
      {children}
    </div>,
    place.slot,
  );
}
