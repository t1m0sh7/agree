"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createSpring, ramp, type Spring } from "@/lib/client/motion/spring";

/**
 * Раскрытие на месте. Высоту ведет пружина, поэтому повторное нажатие на середине пути
 * разворачивает движение без рывка, а соседи снизу едут вместе с краем.
 */
export function Fold({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const spring = useRef<Spring | null>(null);
  // Закрытое содержимое убираем со страницы только после движения.
  const [isMounted, setIsMounted] = useState(open);
  if (open && !isMounted) setIsMounted(true);

  useEffect(() => {
    const element = box.current!;
    const content = () => element.firstElementChild as HTMLElement | null;

    function paint() {
      const inner = content();
      if (!inner) return;
      const { value } = spring.current!;
      element.dataset.moving = "";
      element.style.height = `${value * inner.offsetHeight}px`;
      inner.style.opacity = String(ramp(value, 0.1, 0.8));
      inner.style.transform = `translate3d(0, ${(1 - value) * 14}px, 0)`;
    }
    function done() {
      delete element.dataset.moving;
      element.style.height = "";
      content()?.removeAttribute("style");
      if (spring.current!.target === 0) setIsMounted(false);
    }

    const created = createSpring(box.current!.inert ? 0 : 1, 12, paint, done);
    spring.current = created;
    return () => created.jump(0);
  }, []);

  useLayoutEffect(() => {
    if (!spring.current) return; // первый показ: движения нет
    if (open && spring.current.value === 0) {
      box.current!.dataset.moving = "";
      box.current!.style.height = "0";
    }
    spring.current.to(open ? 1 : 0);
  }, [open]);

  return (
    <div className="fold" id={id} ref={box} inert={!open}>
      {isMounted ? <div>{children}</div> : null}
    </div>
  );
}
