import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const envFile = fileURLToPath(new URL('.env.local', import.meta.url));

// Уже заданные переменные окружения важнее файла: так их можно переопределить для одного запуска.
if (existsSync(envFile)) process.loadEnvFile(envFile);

if (!process.env.ANTHROPIC_API_KEY?.trim()) {
  console.error(
    '\nЖивой прогон не запущен: не задан ANTHROPIC_API_KEY.\n' +
      'Добавьте в .env.local строку ANTHROPIC_API_KEY=<ваш ключ> и повторите npm run eval:live.\n' +
      'Модели задает ANTHROPIC_MODEL, несколько через запятую: claude-sonnet-5-6,claude-haiku-5-5\n' +
      'Прогон обращается к настоящей модели и расходует деньги.\n',
  );
  process.exit(1);
}

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('.', import.meta.url)).replace(/[\\/]$/, '') },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.live.ts'],
    // Модели дается 110 с, остальное запас.
    testTimeout: 125_000,
    // Ответы модели печатаются целиком и сразу, без служебных заголовков.
    disableConsoleIntercept: true,
    reporters: ['verbose'],
  },
});
