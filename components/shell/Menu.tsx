"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { deckPlace } from "@/components/shell/deck-store";
import { lightPlace } from "@/components/shell/Room";
import { ThemeList } from "@/components/shell/ThemeList";
import { Icon, type IconName } from "@/components/ui/Icon";
import { createDock } from "@/lib/client/motion/dock";
import { isSupabaseEnabled } from "@/lib/supabase/enabled";

type Item = { href: string; label: string; short: string; icon: IconName; paths: string[] };

const ITEMS: Item[] = [
  { href: "/", label: "Новая встреча", short: "Новая", icon: "new", paths: [] },
  {
    href: "/history",
    label: "История",
    short: "История",
    icon: "history",
    paths: ["/history", "/meetings"],
  },
  { href: "/tasks", label: "Задачи", short: "Задачи", icon: "tasks", paths: ["/tasks"] },
];
const ACCOUNT: Item = {
  href: "/account",
  label: "Аккаунт",
  short: "Аккаунт",
  icon: "account",
  paths: ["/account", "/login", "/invite"],
};
// Без базы приложение гостевое: входа нет, и пункта в меню тоже
const MENU = isSupabaseEnabled ? [...ITEMS, ACCOUNT] : ITEMS;

export function Menu() {
  const pathname = usePathname();
  const menu = useRef<HTMLElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const themeButton = useRef<HTMLButtonElement>(null);
  const pressedWith = useRef("");
  const [isThemeOpen, setIsThemeOpen] = useState(false);
  const active = MENU.findIndex(
    ({ href, paths }) => href === pathname || paths.some((path) => pathname.startsWith(path)),
  );

  useEffect(() => {
    const dock = createDock(menu.current!);
    deckPlace.set({ slot: slot.current!, dock });
    return () => {
      deckPlace.set(null);
      dock.destroy();
    };
  }, []);

  useEffect(() => deckPlace.get()?.dock.activate(active), [active]);
  useEffect(() => deckPlace.get()?.dock.openThemes(isThemeOpen), [isThemeOpen]);

  /** Плитка и свет едут сразу после нажатия, не дожидаясь раздела. */
  function leaveFor(href: string, index: number) {
    deckPlace.get()?.dock.activate(index);
    document.querySelector<HTMLElement>(".light")!.style.translate = lightPlace(href);
  }

  /** Курсор в полосе не левее кнопки «Тема». На узком экране темы стоят над полосой, зона выше. */
  function isInThemeZone({ clientX: x, clientY: y }: { clientX: number; clientY: number }) {
    const [bar, list] = [".menu-glass", ".menu-themes"].map((selector) =>
      menu.current!.querySelector(selector)!.getBoundingClientRect(),
    );
    return (
      x >= themeButton.current!.getBoundingClientRect().left &&
      x <= Math.max(bar.right, list.right) &&
      y >= Math.min(bar.top, list.top) &&
      y <= bar.bottom
    );
  }

  // Темы закрывает только уход курсора из зоны или касание мимо списка, выбор темы их не закрывает.
  // Место курсора сверяем сами: во время смены темы браузер ложно сообщает, что он ушел с полосы.
  useEffect(() => {
    if (!isThemeOpen) return;
    const page = document.documentElement;
    const onMove = (event: globalThis.PointerEvent) => {
      if (event.pointerType === "mouse" && !isInThemeZone(event)) setIsThemeOpen(false);
    };
    const onPress = (event: globalThis.PointerEvent) => {
      if (!menu.current!.contains(event.target as Node) && !isInThemeZone(event)) {
        setIsThemeOpen(false);
      }
    };
    addEventListener("pointermove", onMove);
    page.addEventListener("pointerleave", onMove); // курсор ушел из окна
    addEventListener("pointerdown", onPress);
    return () => {
      removeEventListener("pointermove", onMove);
      page.removeEventListener("pointerleave", onMove);
      removeEventListener("pointerdown", onPress);
    };
  }, [isThemeOpen]);

  function openOnHover(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse" || (event.target as Element).closest(".menu-deck")) return;
    if (isInThemeZone(event)) setIsThemeOpen(true);
  }

  function closeThemes() {
    // Фокус стоял на образце: возвращаем его на кнопку, иначе он пропадет вместе со списком
    if (document.activeElement?.closest(".menu-themes")) {
      themeButton.current!.focus({ preventScroll: true });
    }
    setIsThemeOpen(false);
  }
  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && isThemeOpen) closeThemes();
  }
  function handleBlur(event: FocusEvent) {
    const next = event.relatedTarget;
    if (next && !menu.current!.contains(next)) setIsThemeOpen(false);
  }

  return (
    <nav
      className="menu"
      ref={menu}
      style={{ "--count": MENU.length + 1, "--active": active } as CSSProperties}
      aria-label="Разделы"
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      onPointerMove={openOnHover}
    >
      <div className="menu-glass" />
      <div className="menu-items">
        <div className="menu-tile" />
        {MENU.map(({ href, label, short, icon }, index) => (
          <Link
            key={href}
            href={href}
            data-item
            style={{ "--index": index } as CSSProperties}
            onClick={() => setIsThemeOpen(false)}
            onNavigate={() => leaveFor(href, index)}
            aria-label={label}
            aria-current={index === active ? "page" : undefined}
          >
            <i className="disc" />
            <span className="ico">
              <Icon name={icon} />
            </span>
            <span className="cap">{short}</span>
          </Link>
        ))}
        <button
          ref={themeButton}
          type="button"
          data-item
          style={{ "--index": MENU.length } as CSSProperties}
          aria-label="Тема оформления"
          aria-expanded={isThemeOpen}
          aria-controls="themes"
          onPointerDown={(event) => {
            pressedWith.current = event.pointerType;
          }}
          onClick={() => {
            // Мышь уже открыла список наведением, нажатие не должно его захлопнуть. Чем нажали, помним
            // с pointerdown: сам click в Safari и после касания называет себя мышью.
            setIsThemeOpen(pressedWith.current === "mouse" || !isThemeOpen);
            pressedWith.current = ""; // следующий click может прийти с клавиатуры
          }}
        >
          <i className="disc" />
          <span className="ico">
            <Icon name="palette" />
          </span>
          <span className="cap">Тема</span>
        </button>
      </div>
      <ThemeList open={isThemeOpen} />
      <div className="menu-deck">
        <div ref={slot} />
      </div>
      <div aria-hidden="true">
        {MENU.map(({ href, label }) => (
          <span key={href} className="menu-tip">
            {label}
          </span>
        ))}
        <span className="menu-tip">Тема</span>
      </div>
    </nav>
  );
}
