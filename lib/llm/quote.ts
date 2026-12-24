export const MAX_QUOTE_LENGTH = 300;
const MAX_SEARCH_LENGTH = 1000; // длиннее цитата не бывает: модель просим уложиться в 200 знаков

/**
 * Готовит расшифровку один раз и возвращает функцию поиска цитат в ней.
 * Поиск отдает фрагмент исходного текста, а не слова модели.
 * Нет такого фрагмента: null, значит модель пересказала или придумала.
 */
export function createQuoteFinder(transcript: string) {
  const { text, positions } = normalize(transcript);

  return (quote: string | null): string | null => {
    if (!quote || quote.length > MAX_SEARCH_LENGTH) return null;
    // Кавычки по краям модель могла добавить от себя.
    const wanted = normalize(quote).text.replace(/^[" ]+|[" ]+$/g, "");
    if (!wanted) return null;

    const start = text.indexOf(wanted);
    if (start < 0) return null;
    const end = positions[start + wanted.length - 1] + 1;
    return shorten(transcript.slice(positions[start], end));
  };
}

/** Убирает различия, которые не меняют слов. positions[i]: место символа text[i] в исходной строке. */
function normalize(source: string): { text: string; positions: number[] } {
  let text = "";
  let previous = "";
  const positions: number[] = [];
  for (let i = 0; i < source.length; i++) {
    const char = simplify(source[i]);
    if (char === " " && previous === " ") continue; // несколько пробелов подряд считаем одним
    text += char;
    previous = char;
    positions.push(i);
  }
  return { text, positions };
}

function simplify(char: string): string {
  if (/\s/.test(char)) return " ";
  if (/["'`«»“”„‘’]/.test(char)) return '"';
  if (/[‐‑‒–—―−]/.test(char)) return "-";
  const lower = char.toLowerCase();
  if (lower === "ё") return "е";
  return lower.length === 1 ? lower : char; // иначе positions разойдутся с text
}

function shorten(quote: string): string {
  if (quote.length <= MAX_QUOTE_LENGTH) return quote;
  return quote.slice(0, MAX_QUOTE_LENGTH + 1).replace(/\s+\S*$/, "").slice(0, MAX_QUOTE_LENGTH);
}
