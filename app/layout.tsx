import type { Metadata, Viewport } from "next";
import { Golos_Text, Sofia_Sans_Extra_Condensed } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const textFont = Golos_Text({
  subsets: ["cyrillic", "latin"],
  variable: "--font-text",
});

const displayFont = Sofia_Sans_Extra_Condensed({
  subsets: ["cyrillic", "latin"],
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: "Резюме встречи",
  description: "Вставьте расшифровку встречи и получите краткое резюме и список задач.",
};

export const viewport: Viewport = {
  themeColor: "#c3ddd5",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={`${textFont.variable} ${displayFont.variable}`}>
      <body>{children}</body>
    </html>
  );
}
