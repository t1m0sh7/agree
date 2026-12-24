"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { getDeckPlace, setDeckPlace } from "@/components/shell/deck-store";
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
  const active = MENU.findIndex(
    ({ href, paths }) => href === pathname || paths.some((path) => pathname.startsWith(path)),
  );

  useEffect(() => {
    const dock = createDock(menu.current!);
    setDeckPlace({ slot: slot.current!, dock });
    return () => {
      setDeckPlace(null);
      dock.destroy();
    };
  }, []);

  useEffect(() => getDeckPlace()?.dock.activate(active), [active]);

  return (
    <nav className="menu" ref={menu} aria-label="Разделы">
      <div className="menu-glass glass glass-pill" />
      <div className="menu-items">
        <div className="menu-circle" />
        {MENU.map(({ href, label, short, icon }, index) => (
          <Link
            key={href}
            href={href}
            data-item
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
      </div>
      <div className="menu-deck">
        <div ref={slot} />
      </div>
      <div aria-hidden="true">
        {MENU.map(({ href, label }) => (
          <span key={href} className="menu-tip">
            {label}
          </span>
        ))}
      </div>
    </nav>
  );
}
