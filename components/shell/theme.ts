// Тема хранится в атрибуте data-theme у <html>. До первой отрисовки его ставит public/theme.js.
import { useSyncExternalStore } from "react";

/** bar: цвет панели браузера на телефоне, swatch: образец из фона и акцента темы */
export const THEMES = [
  { id: "a", name: "Бутылочное стекло", bar: "#0a1c17", swatch: ["#16382e", "#ead3a7"] },
  { id: "b", name: "Кость и графит", bar: "#bfc0b7", swatch: ["#eeeee8", "#1d1e1d"] },
  { id: "c", name: "Пасмурный залив", bar: "#7c99a3", swatch: ["#86a3ad", "#0f313d"] },
];

function subscribe(onChange: () => void) {
  const watch = new MutationObserver(onChange);
  watch.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => watch.disconnect();
}
export const useTheme = () =>
  useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.theme ?? "a",
    () => "a",
  );

let latest: ViewTransition | null = null;
let recoloring = 0;

/**
 * Смена темы в Safari на iPhone. Снимок всего экрана там делается рывками, поэтому меняется
 * только стена: под нее кладем копию прежней, а сама она проявляется уже в новой теме.
 */
function revealWall(apply: () => void) {
  const root = document.documentElement;
  const was = root.dataset.theme ?? "a";
  const wall = document.querySelector<HTMLElement>(".wall")!;
  const old = wall.cloneNode(true) as HTMLElement;
  old.dataset.theme = was; // палитра прежней темы действует только внутри копии
  old.querySelectorAll(`img:not(.light-${was})`).forEach((img) => img.remove());
  wall.before(old);

  root.classList.add("recolor");
  apply();
  clearTimeout(recoloring);
  recoloring = window.setTimeout(() => root.classList.remove("recolor"), 600);
  wall
    .animate({ opacity: [0, 1] }, { duration: 520, easing: "ease-out" })
    .finished.finally(() => old.remove());
}

/** Новая тема расходится кругом от нажатого образца. */
export function setTheme(id: string, from: Element) {
  const root = document.documentElement;
  const apply = () => {
    root.dataset.theme = id;
    try {
      localStorage.setItem("theme", id);
    } catch {
      // хранилище закрыто: тема проживет до закрытия вкладки
    }
  };
  if (CSS.supports("-webkit-touch-callout", "none")) return revealWall(apply);
  if (!document.startViewTransition) return apply();

  const { left, top, width, height } = from.getBoundingClientRect();
  const [x, y] = [left + width / 2, top + height / 2];
  root.style.setProperty("--from-x", `${x}px`);
  root.style.setProperty("--from-y", `${y}px`);
  // До дальнего угла и не дальше: круг виден все время, пока идет анимация
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty("--to-radius", `${radius}px`);
  root.classList.add("repaint");
  const transition = document.startViewTransition(apply);
  latest = transition;

  // Пока идет круг, страница закрыта его снимком и нажатий не получает. Нажали на другой образец:
  // круг завершаем сразу, а нажатие передаем образцу.
  const onClick = ({ clientX, clientY }: MouseEvent) => {
    transition.skipTransition();
    transition.finished.then(() =>
      document
        .elementFromPoint(clientX, clientY)
        ?.closest<HTMLElement>(".menu-themes button")
        ?.click(),
    );
  };
  // Не сразу: иначе сюда же попадет нажатие, которое и сменило тему
  transition.ready.then(() => addEventListener("click", onClick)).catch(() => {});
  transition.finished.finally(() => {
    removeEventListener("click", onClick);
    // Тему успели сменить еще раз: класс нужен новому кругу
    if (latest === transition) root.classList.remove("repaint");
  });
}
