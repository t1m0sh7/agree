// Превращает слова о сроке («до среды») в дату. Считаем кодом, а не моделью: так результат предсказуем.
// Фраза должна подойти под правило целиком. Осталось хоть одно непонятное слово: null,
// потому что неверная дата хуже пустой.

const WEEKDAYS = [
  /^воскресень[еюя]$/,
  /^понедельник[ауе]?$/,
  /^вторник[ауе]?$/,
  /^сред[ауые]$/,
  /^четверг[ауе]?$/,
  /^пятниц[ауые]$/,
  /^суббот[ауые]$/,
];

const MONTHS = [
  "января", "февраля", "марта", "апреля", "мая", "июня",
  "июля", "августа", "сентября", "октября", "ноября", "декабря",
];

// Начала слов «первого», «второму», «третье»: место в списке равно числу.
const ORDINALS = [
  "нулев", "перв", "втор", "треть", "четверт", "пят", "шест", "седьм", "восьм", "девят", "десят",
  "одиннадцат", "двенадцат", "тринадцат", "четырнадцат", "пятнадцат", "шестнадцат", "семнадцат",
  "восемнадцат", "девятнадцат", "двадцат",
];

const NUMBERS = ["ноль", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять", "десять"];

const RECENT_DAYS = 180;

// Время суток на дату не влияет, в словах срока оно остается.
const TIME_OF_DAY = [
  /(до|к|после) обед[ау]/,
  /(до|к) конц[ау] дня/,
  /(до|к|с) (утр|вечер)[ау]/,
  /утром|днем|вечером|ночью/,
  /((до|к|в) )?\d{1,2}:\d\d/,
  /(до|к|в) \d{1,2} (час(а|ов|ам)|утра|вечера)/,
].map((pattern) => new RegExp(`(?<![а-я\\d])(${pattern.source})(?![а-я\\d])`, "g"));

/** Срок в виде YYYY-MM-DD. meetingDate тоже YYYY-MM-DD: от нее считаем, часы сервера не нужны. */
export function countDueDate(deadline: string | null, meetingDate: string | null): string | null {
  if (!deadline || !meetingDate) return null;
  const meeting = new Date(meetingDate); // дату без времени JS читает как полночь UTC
  return findDate(simplify(deadline), meeting)?.toISOString().slice(0, 10) ?? null;
}

function simplify(deadline: string): string {
  let words = deadline.toLowerCase().replace(/ё/g, "е");
  for (const pattern of TIME_OF_DAY) words = words.replace(pattern, " ");
  return words.replace(/,|\.$/g, " ").replace(/\s+/g, " ").trim();
}

function findDate(words: string, meeting: Date): Date | null {
  const month = meeting.getUTCMonth();
  const daysToSunday = (7 - meeting.getUTCDay()) % 7;

  if (/^(на этой неделе|(до|к|в) конц[ауе] (этой )?недели)$/.test(words)) return addDays(meeting, daysToSunday);
  if (/^(на следующей неделе|(до|к|в) конц[ауе] следующей недели)$/.test(words)) {
    return addDays(meeting, daysToSunday + 7);
  }

  if (words === "через неделю") return addDays(meeting, 7);
  const inDays = words.match(/^через (\S+) (день|дня|дней|неделю|недели|недель)$/);
  if (inDays) {
    const count = readNumber(inDays[1]);
    return count === null ? null : addDays(meeting, inDays[2].startsWith("нед") ? count * 7 : count);
  }

  const when = words.replace(/^(не (позднее|позже) )?((до|к|ко|в|во|на) )?/, "");
  if (/^(сегодня( же)?|прямо сейчас)$/.test(when)) return meeting;
  if (when === "завтра") return addDays(meeting, 1);
  if (when === "послезавтра") return addDays(meeting, 2);

  const dayName = when.replace(/^(эт|ближайш)[а-я]+ /, "");
  const weekday = WEEKDAYS.findIndex((pattern) => pattern.test(dayName));
  // От 1 до 7 дней вперед: «в четверг» на встрече в четверг значит через неделю.
  if (weekday >= 0) return addDays(meeting, ((weekday - meeting.getUTCDay() + 6) % 7) + 1);

  if (/^конц[ауе] ((этого|текущего) )?квартала$/.test(when)) {
    const nextQuarter = Math.floor(month / 3) * 3 + 3;
    return new Date(Date.UTC(meeting.getUTCFullYear(), nextQuarter, 0)); // день перед следующим кварталом
  }

  const monthEnd = when.match(/^конц[ауе] (?:этого )?([а-я]+)$/);
  if (monthEnd) {
    const index = monthEnd[1] === "месяца" ? month : MONTHS.indexOf(monthEnd[1]);
    // Нулевой день следующего месяца это последний день нужного.
    return index < 0 ? null : pickYear(meeting, (y) => new Date(Date.UTC(y, index + 1, 0)));
  }

  const named = when.match(new RegExp(`^(.+) (${MONTHS.join("|")})(?: (20\\d\\d)(?: (?:года?|г))?)?$`));
  if (named) return dayOfMonth(meeting, readDay(named[1]), MONTHS.indexOf(named[2]), named[3]);
  const numeric = when.match(/^(\d{1,2})\.(\d{1,2})(?:\.(20\d\d))?$/);
  if (numeric) return dayOfMonth(meeting, Number(numeric[1]), Number(numeric[2]) - 1, numeric[3]);
  return null;
}

function dayOfMonth(meeting: Date, day: number, month: number, statedYear?: string): Date | null {
  const inYear = (year: number) => new Date(Date.UTC(year, month, day));
  const date = statedYear ? inYear(Number(statedYear)) : pickYear(meeting, inYear);
  if (!date) return null;
  // JS превращает 31 ноября в 1 декабря, а нам нужна только настоящая дата.
  return date.getUTCMonth() === month && date.getUTCDate() === day ? date : null;
}

/**
 * Год не назвали: берем год встречи. Если дата уже прошла, то давно прошедшая значит следующий год
 * («до 11 января» в декабре), а недавняя непонятна («до 20 декабря» 24 декабря): null.
 */
function pickYear(meeting: Date, inYear: (year: number) => Date): Date | null {
  const year = meeting.getUTCFullYear();
  const date = inYear(year);
  if (date >= meeting) return date;
  return date < addDays(meeting, -RECENT_DAYS) ? inYear(year + 1) : null;
}

/** «25», «25-го» или «двадцать пятого». Не число: 0, такой даты не бывает. */
function readDay(words: string): number {
  const digits = words.match(/^(\d{1,2})(-?(го|му|е))?$/);
  if (digits) return Number(digits[1]);
  const spelled = words.match(/^(?:(двадцать|тридцать) )?([а-я]+?)(ого|его|ому|ему|ое|е)$/);
  if (!spelled) return 0;
  const [, tens, stem] = spelled;
  if (!tens) return stem === "тридцат" ? 30 : Math.max(ORDINALS.indexOf(stem), 0);
  const units = ORDINALS.indexOf(stem);
  return units >= 1 && units <= 9 ? (tens === "двадцать" ? 20 : 30) + units : 0;
}

function readNumber(word: string): number | null {
  if (word === "две") return 2;
  const number = /^\d{1,3}$/.test(word) ? Number(word) : NUMBERS.indexOf(word);
  return number > 0 ? number : null;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000); // в UTC нет перехода на летнее время
}
