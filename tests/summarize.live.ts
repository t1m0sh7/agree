import { afterAll, describe, expect, test, vi } from 'vitest';
import { fixtures } from '@/fixtures';
import { evaluate } from '@/fixtures/evaluate';
import { summarizeMeeting } from '@/lib/llm/summarize';

// Настоящие платные запросы. Запуск: npm run eval:live
// Модели берутся из ANTHROPIC_MODEL, несколько можно указать через запятую.
const models = (process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-6')
  .split(',')
  .map((model) => model.trim())
  .filter(Boolean);

const runs: { model: string; seconds: number; passed: boolean }[] = [];

describe.each(models)('%s', (model) => {
  test.each(fixtures)('$name', async (fixture) => {
    vi.stubEnv('ANTHROPIC_MODEL', model);
    const run = { model, seconds: 0, passed: false };
    runs.push(run);

    const startedAt = performance.now();
    const outcome = await summarizeMeeting(fixture.transcript).then(
      (result) => ({ result }),
      (error: unknown) => ({ error }),
    );
    run.seconds = (performance.now() - startedAt) / 1000;

    const answer =
      'result' in outcome ? JSON.stringify(outcome.result, null, 2) : `Ошибка: ${outcome.error}`;
    console.log(`\n[${model}] ${run.seconds.toFixed(1)} с | ${fixture.name}\n${answer}`);

    if ('error' in outcome) throw outcome.error;
    expect(evaluate(outcome.result, fixture)).toEqual([]);
    run.passed = true;
  });
});

afterAll(() => {
  const lines = models.map((model) => {
    const own = runs.filter((run) => run.model === model);
    if (own.length === 0) return `${model}: не запускалась`;
    const seconds = own.map((run) => run.seconds);
    const average = seconds.reduce((sum, value) => sum + value, 0) / seconds.length;
    const passed = own.filter((run) => run.passed).length;
    return (
      `${model}: верно ${passed} из ${own.length}, ` +
      `в среднем ${average.toFixed(1)} с, дольше всего ${Math.max(...seconds).toFixed(1)} с`
    );
  });
  console.log(`\nИТОГ\n${lines.join('\n')}\n`);
});
