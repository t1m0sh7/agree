/** plural(3, "задача", "задачи", "задач") -> «3 задачи» */
export function plural(count: number, one: string, few: string, many: string): string {
  const tens = count % 100;
  const units = count % 10;
  const word =
    units === 1 && tens !== 11 ? one
    : units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few
    : many;
  return `${count} ${word}`;
}
