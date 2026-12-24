import { useSyncExternalStore } from "react";

/** Значение, общее для всех страниц: переживает переходы между ними и обновляет экран при изменении. */
export function createValue<T>(initial: T) {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set(next: T) {
      current = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    initial: () => initial, // это видит сервер и первый рендер в браузере
  };
}

export function useValue<T>(value: ReturnType<typeof createValue<T>>): T {
  return useSyncExternalStore(value.subscribe, value.get, value.initial);
}
