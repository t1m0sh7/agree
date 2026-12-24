"use client";

import Lenis from "lenis";
import { useEffect, useRef } from "react";
import { clamp } from "@/lib/client/motion/spring";

const EDGE = 12; // отступ полосы от краев экрана

/** Плавная прокрутка и своя полоса. Полоса лежит поверх страницы и видна, только когда есть что прокручивать. */
export function SmoothScroll() {
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Движение здесь часть оформления, поэтому настройку «уменьшить движение» не учитываем
    const lenis = new Lenis({ autoRaf: true, lerp: 0.1, respectReducedMotion: false });
    const track = bar.current!;
    const thumb = track.firstElementChild as HTMLElement;
    const page = document.documentElement;
    let hiding = 0;

    const trackHeight = () => innerHeight - EDGE * 2;
    const hiddenPart = () => page.scrollHeight - innerHeight;

    function place() {
      const hidden = hiddenPart();
      track.classList.toggle("has", hidden > 1);
      const size = Math.max(44, (trackHeight() * innerHeight) / page.scrollHeight);
      const shift = (trackHeight() - size) * clamp(scrollY / Math.max(1, hidden));
      thumb.style.height = `${size}px`;
      thumb.style.transform = `translate3d(0, ${shift}px, 0)`;
    }
    function onScroll() {
      place();
      track.classList.add("live");
      clearTimeout(hiding);
      hiding = window.setTimeout(() => track.classList.remove("live"), 900);
    }
    function onDrag(event: PointerEvent) {
      if (!thumb.hasPointerCapture(event.pointerId)) return;
      const ratio = hiddenPart() / (trackHeight() - thumb.offsetHeight);
      lenis.scrollTo(scrollY + event.movementY * ratio, { immediate: true });
    }
    const onGrab = (event: PointerEvent) => {
      event.preventDefault();
      thumb.setPointerCapture(event.pointerId);
    };

    const watch = new ResizeObserver(place);
    watch.observe(document.body);
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", place);
    thumb.addEventListener("pointerdown", onGrab);
    thumb.addEventListener("pointermove", onDrag);
    return () => {
      watch.disconnect();
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", place);
      thumb.removeEventListener("pointerdown", onGrab);
      thumb.removeEventListener("pointermove", onDrag);
      lenis.destroy();
    };
  }, []);

  return (
    <div className="scrollbar" ref={bar} aria-hidden="true">
      <i />
    </div>
  );
}
