import localFont from "next/font/local";

// Golos: основной текст. Без поправки высоты буквы стоят на пиксель ниже середины строки,
// и имена в пилюлях кажутся съехавшими.
const textCyrillic = localFont({
  src: "./fonts/golos-text-cyrillic-wght-normal.woff2",
  weight: "400 900",
  variable: "--golos-cyrillic",
  adjustFontFallback: false,
  declarations: [
    { prop: "unicode-range", value: "U+0301,U+0400-045F,U+0490-0491,U+2116" },
    { prop: "ascent-override", value: "92%" },
    { prop: "descent-override", value: "28%" },
    { prop: "line-gap-override", value: "0%" },
  ],
});
const textLatin = localFont({
  src: "./fonts/golos-text-latin-wght-normal.woff2",
  weight: "400 900",
  variable: "--golos-latin",
  adjustFontFallback: false,
  declarations: [
    { prop: "unicode-range", value: "U+0000-00FF,U+2000-206F,U+2190-2193,U+2212" },
    { prop: "ascent-override", value: "92%" },
    { prop: "descent-override", value: "28%" },
    { prop: "line-gap-override", value: "0%" },
  ],
});
// Geologica: заголовки и резюме.
const displayCyrillic = localFont({
  src: "./fonts/geologica-cyrillic-wght-normal.woff2",
  weight: "100 900",
  variable: "--geologica-cyrillic",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0301,U+0400-045F,U+0490-0491,U+2116" }],
});
const displayLatin = localFont({
  src: "./fonts/geologica-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--geologica-latin",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF,U+2000-206F,U+2190-2193,U+2212" }],
});

export const fontVariables = [textCyrillic, textLatin, displayCyrillic, displayLatin]
  .map((font) => font.variable)
  .join(" ");
