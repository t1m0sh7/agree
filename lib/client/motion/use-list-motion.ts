"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

type Place = { node: HTMLElement; left: number; top: number; width: number };

/**
 * Список, который меняется плавно: оставшиеся строки съезжаются, удаленные гаснут на своем месте.
 * У каждой строки должен быть data-key. Приход новых строк дает класс arrive.
 */
export function useListMotion(list: RefObject<HTMLElement | null>) {
  const places = useRef(new Map<string, Place>());

  useLayoutEffect(() => {
    if (!list.current) return;
    const before = places.current;
    const now = new Map<string, Place>();
    for (const node of list.current.querySelectorAll<HTMLElement>(":scope > [data-key]")) {
      // offsetTop, а не место на экране: прокрутка и незаконченное движение на него не влияют.
      now.set(node.dataset.key!, {
        node,
        left: node.offsetLeft,
        top: node.offsetTop,
        width: node.offsetWidth,
      });
    }

    for (const [key, { node, top }] of now) {
      const old = before.get(key);
      if (!old || old.top === top) continue;
      const from = { transform: `translate3d(0, ${old.top - top}px, 0)` };
      node.animate([from, { transform: "none" }], {
        duration: 640,
        easing: getComputedStyle(node).getPropertyValue("--e-spring"),
      });
    }
    for (const [key, old] of before) if (!now.has(key)) fadeCopy(list.current, old);
    places.current = now;
  });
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
  copy
    .animate([{}, { opacity: 0, transform: "translate3d(0, 46px, 0) scale(.95)" }], {
      duration: 300,
      easing: "cubic-bezier(.4, 0, 1, 1)",
      fill: "forwards",
    })
    .finished.finally(() => copy.remove());
}
