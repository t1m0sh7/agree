"use client";

import { usePathname } from "next/navigation";
import lightA from "./light/a.webp";
import lightB from "./light/b.webp";
import lightC from "./light/c.webp";

// Свет нарисован заранее, по картинке на тему. Загружаем сразу все три: тема сменится без ожидания.
const LIGHTS = { a: lightA, b: lightB, c: lightC };

/** Свет стоит в каждом разделе по-своему и переезжает вместе с плиткой меню. */
export function lightPlace(path: string): string {
  if (/^\/(history|meetings)/.test(path)) return "-3% 0";
  if (path.startsWith("/tasks")) return "-6% 0";
  if (/^\/(account|login|invite)/.test(path)) return "-9% 0";
  return "0% 0";
}

/** Стена переговорной со светом из окна: он и делает стекло видимым. */
export function Room() {
  const path = usePathname();
  return (
    <div className="room" aria-hidden="true">
      <div className="wall">
        <div className="light" style={{ translate: lightPlace(path) }}>
          {Object.entries(LIGHTS).map(([theme, { src }]) => (
            // Картинка уже нужного размера, next/image здесь ничего не даст.
            // eslint-disable-next-line @next/next/no-img-element
            <img key={theme} className={`light-${theme}`} src={src} alt="" decoding="sync" />
          ))}
        </div>
      </div>
    </div>
  );
}
