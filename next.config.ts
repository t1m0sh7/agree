import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Что странице разрешено загружать: только свое, с нашего адреса.
// 'unsafe-inline' нужен, потому что Next вставляет в страницу встроенные скрипты и стили. Поэтому
// внедренный в страницу скрипт эта политика не остановит, она закрывает чужие адреса и чужой iframe.
// 'unsafe-eval' нужен только next dev, в сборку он не попадает.
// Вход и база живут на адресе Supabase: разрешаем запросы к нему, если он задан.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `connect-src 'self'${supabaseUrl ? ` ${new URL(supabaseUrl).origin}` : ""}`,
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Сборка для своего сервера: в .next/standalone лежит все, что нужно для запуска, npm install там не нужен.
  output: "standalone",
  // Картинки на сервере не обрабатываем. Поэтому двоичный пакет sharp не нужен, scripts/deploy.sh его не отправляет.
  images: { unoptimized: true },
  // Адрес сайта записываем при сборке. Иначе страницы, которые сервер собирает на каждый запрос
  // (приглашение, встреча), не знают его и отдают мессенджеру картинку с адресом localhost.
  env: { SITE_URL: process.env.SITE_URL ?? "" },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default nextConfig;
