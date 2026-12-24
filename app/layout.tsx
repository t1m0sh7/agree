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

const TITLE = "Договорились";
const DESCRIPTION = "Вставьте текст встречи и получите краткое резюме и список задач.";
const IMAGE = { url: "/og.png", width: 1200, height: 630, alt: "О чем договорились на встрече?" };

export const metadata: Metadata = {
  // Полный адрес картинки для мессенджеров. Записывается при сборке
  metadataBase: process.env.SITE_URL ? new URL(process.env.SITE_URL) : null,
  title: { default: TITLE, template: `%s. ${TITLE}` },
  description: DESCRIPTION,
  openGraph: { type: "website", locale: "ru_RU", siteName: TITLE, title: TITLE, description: DESCRIPTION, images: [IMAGE] },
  twitter: { card: "summary_large_image" },
  // На iPhone с домашнего экрана: страница занимает весь экран, часы стоят поверх нее
  appleWebApp: { title: TITLE, statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0a1c17",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={fontVariables} suppressHydrationWarning>
      <head>
        {/* Обычный, не отложенный скрипт: тема и пауза анимаций нужны до первой отрисовки */}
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
