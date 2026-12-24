// Запускает сборку так же, как на сервере: next start не работает с output: "standalone".
// public и .next/static Next туда не кладет, их копирует и scripts/deploy.sh.
import { cpSync, rmSync } from 'node:fs';

const target = '.next/standalone';
for (const [from, to] of [
  ['.next/static', `${target}/.next/static`],
  ['public', `${target}/public`],
]) {
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}
await import('../.next/standalone/server.js');
