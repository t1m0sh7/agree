// Связь между <Deck> на странице и меню внизу: меню дает место для кнопок и умеет в него раскрываться.
import type { Dock } from "@/lib/client/motion/dock";

type Place = { slot: HTMLElement; dock: Dock };

let place: Place | null = null;
const listeners = new Set<() => void>();

export function setDeckPlace(next: Place | null) {
  place = next;
  listeners.forEach((listener) => listener());
}
export const getDeckPlace = () => place;
export function subscribeToDeck(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
