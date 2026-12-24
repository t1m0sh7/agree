// Запасной счетчик на время, когда база не отвечает. Он свой у каждого запущенного сервера
// и обнуляется при перезапуске, поэтому неточный. Но без него сбой базы открывал бы бесконечные платные разборы.
const HOUR_MS = 60 * 60 * 1000;
const PER_ADDRESS = 5;
const PER_INSTANCE = 30;

let hour = 0;
let total = 0;
const used = new Map<string, number>();

/** Занимает попытку. false: на этот час попытки кончились. */
export function takeFromMemory(address: string): boolean {
  const now = Math.floor(Date.now() / HOUR_MS);
  if (now !== hour) {
    resetMemoryLimit();
    hour = now;
  }
  const count = used.get(address) ?? 0;
  if (count >= PER_ADDRESS || total >= PER_INSTANCE) return false;
  used.set(address, count + 1);
  total += 1;
  return true;
}

/** Возвращает и личную, и общую попытку, как и в базе. */
export function returnToMemory(address: string) {
  used.set(address, Math.max((used.get(address) ?? 0) - 1, 0));
  total = Math.max(total - 1, 0);
}

export function resetMemoryLimit() {
  total = 0;
  used.clear();
}
