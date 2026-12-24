import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppNotices } from "@/components/account/AppNotices";
import { Logo } from "@/components/shell/Logo";
import { Menu } from "@/components/shell/Menu";
import { Room } from "@/components/shell/Room";
import { SmoothScroll } from "@/components/shell/SmoothScroll";
import { fontVariables } from "./fonts";
import "lenis/dist/lenis.css";
import "./globals.css";
import "@/components/shell/shell.css";

export const metadata: Metadata = {
  title: { default: "Договорились", template: "%s. Договорились" },
  description: "Вставьте расшифровку встречи и получите краткое резюме и список задач.",
};

export const viewport: Viewport = {
  themeColor: "#0a1c17",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={fontVariables} suppressHydrationWarning>
      <head>
        {/* Обычный, не отложенный скрипт: сохраненная тема нужна до первой отрисовки */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme.js" />
      </head>
      <body>
        <Room />
        <div className="top">
          <Link className="brand" href="/">
            <Logo />
            Договорились
          </Link>
        </div>
        <main className="stage">
          <div className="col">{children}</div>
        </main>
        <Menu />
        <AppNotices />
        <SmoothScroll />
      </body>
    </html>
  );
}
