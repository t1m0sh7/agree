import type { MetadataRoute } from "next";

/** Как сайт выглядит, когда его ставят на домашний экран. Цвета темы по умолчанию. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Договорились",
    short_name: "Договорились",
    description: "Вставьте текст встречи и получите краткое резюме и список задач.",
    lang: "ru",
    start_url: "/",
    display: "standalone",
    background_color: "#0a1c17",
    theme_color: "#0a1c17",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      // Знак далеко от краев: система обрежет значок своей формой
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
