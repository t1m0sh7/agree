// Связь между <Deck> на странице и меню внизу: меню дает место для кнопок и умеет в него раскрываться.
import type { Dock } from "@/lib/client/motion/dock";
import { createValue } from "@/lib/client/store/value";

export const deckPlace = createValue<{ slot: HTMLElement; dock: Dock } | null>(null);
