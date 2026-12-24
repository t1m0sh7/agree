"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

const MOVE_MS = 640;

type Place = { node: HTMLElement; left: number; top: number; width: number };
type Layout = { places: Map<string, Place>; height: number };

/**
 * Список, который меняется плавно: оставшиеся строки съезжаются, удаленные гаснут на своем месте.
 * У каждой строки должен быть data-key. Приход новых строк дает класс arrive.
 * pushesBelow: под списком есть что-то еще, и оно едет вслед за его высотой.
 */
export function useListMotion(list: RefObject<HTMLElement | null>, pushesBelow = false) {
  const last = useRef<Layout | null>(null);

  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    const before = last.current;
    const now = measure(box);
    last.current = now;
    if (!before) return;

    const easing = getComputedStyle(box).getPropertyValue("--e-spring");
    let isChanged = false;
    for (const [key, { node, top }] of now.places) {
      const old = before.places.get(key);
      if (!old) {
        isChanged = true;
        node.style.setProperty("--i", "0"); // пришла одна: ждать очереди незачем
        continue;
      }
      if (Math.abs(old.top - top) < 2) continue;
      // Строка могла еще ехать: продолжаем с того места, где она сейчас видна.
      const shift = old.top - top + new DOMMatrix(getComputedStyle(node).transform).m42;
      node.animate([{ transform: `translate3d(0, ${shift}px, 0)` }, { transform: "none" }], { duration: MOVE_MS, easing });
    }
    for (const [key, old] of before.places) {
      if (now.places.has(key)) continue;
      isChanged = true;
      fadeCopy(box, old);
    }
    if (pushesBelow && isChanged) {
      const rest = before.height - now.height + parseFloat(getComputedStyle(box).marginBottom);
      box.animate([{ marginBottom: `${rest}px` }, { marginBottom: "0px" }], { duration: MOVE_MS, easing });
    }
  });

  // Строки раскрываются и сами, без React. Запоминаем и эти места, иначе следующая перемена
  // двигала бы соседей оттуда, где они были до раскрытия.
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    const watch = new ResizeObserver(() => (last.current = measure(box)));
    for (const row of box.children) watch.observe(row);
    return () => watch.disconnect();
  });
}

function measure(list: HTMLElement): Layout {
  const places = new Map<string, Place>();
  for (const node of list.querySelectorAll<HTMLElement>(":scope > [data-key]")) {
    // offsetTop, а не место на экране: прокрутка и незаконченное движение на него не влияют.
    places.set(node.dataset.key!, { node, left: node.offsetLeft, top: node.offsetTop, width: node.offsetWidth });
  }
  return { places, height: list.offsetHeight };
}

/** React уже убрал строку. Показываем вместо нее копию, которая гаснет и опускается. */
function fadeCopy(list: HTMLElement, { node, left, top, width }: Place) {
  const parent = list.offsetParent;
  if (!parent) return;
  // Координаты строк отсчитаны от ближайшего positioned-предка: это сам список, если он position: relative.
  const host = getComputedStyle(list).position === "static" ? parent : list;
  const copy = node.cloneNode(true) as HTMLElement;
  copy.inert = true;
  copy.classList.remove("arrive");
  copy.removeAttribute("data-key");
  copy.setAttribute("aria-hidden", "true");
  Object.assign(copy.style, {
    position: "absolute",
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
  });
  host.append(copy);
  const isTall = copy.offsetHeight > 200; // открытая форма: соседи едут сквозь нее
  copy
    .animate([{}, { opacity: 0, transform: "translate3d(0, 46px, 0) scale(.95)" }], {
      duration: isTall ? 160 : 300,
      easing: "cubic-bezier(.4, 0, 1, 1)",
      fill: "forwards",
    })
    .finished.finally(() => copy.remove());
}
