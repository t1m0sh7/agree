import { afterAll, describe, expect, test, vi } from 'vitest';
import { fixtures, MEETING_DATE } from '@/fixtures';
import { evaluate, matchTasks } from '@/fixtures/evaluate';
import { summarizeMeeting } from '@/lib/llm/summarize';

// Настоящие платные запросы. Запуск: npm run eval:live
// Модели берутся из ANTHROPIC_MODEL, несколько можно указать через запятую.
const models = (process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-6')
  .split(',')
  .map((model) => model.trim())
  .filter(Boolean);

const runs: {
  model: string;
  seconds: number;
  passed: boolean;
  expected: number;
  missed: number;
  extra: number;
  input: number;
  output: number;
}[] = [];

// Токены видны только в ответе API, summarizeMeeting их не возвращает. Поэтому читаем копию ответа.
const usage = { input: 0, output: 0 };
const realFetch = globalThis.fetch;
vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
  const response = await realFetch(...args);
  const body = await response.clone().json().catch(() => null);
  usage.input = body?.usage?.input_tokens ?? 0;
  usage.output = body?.usage?.output_tokens ?? 0;
  return response;
});

describe.each(models)('%s', (model) => {
  test.each(fixtures)('$name', async (fixture) => {
    vi.stubEnv('ANTHROPIC_MODEL', model);
    const expected = fixture.tasks.length;
    const run = { model, seconds: 0, passed: false, expected, missed: expected, extra: 0, input: 0, output: 0 };
    Object.assign(usage, { input: 0, output: 0 });
    runs.push(run);

    const startedAt = performance.now();
    const outcome = await summarizeMeeting(fixture.transcript, MEETING_DATE).then(
      (result) => ({ result }),
      (error: unknown) => ({ error }),
    );
    run.seconds = (performance.now() - startedAt) / 1000;
    Object.assign(run, usage);

    const answer =
      'result' in outcome ? JSON.stringify(outcome.result, null, 2) : `Ошибка: ${outcome.error}`;
    console.log(`\n[${model}] ${run.seconds.toFixed(1)} с, токены ${run.input} + ${run.output} | ${fixture.name}\n${answer}`);

    if ('error' in outcome) throw outcome.error;
    const { missed, extra } = matchTasks(outcome.result.tasks, fixture.tasks);
    run.missed = missed.length;
    run.extra = extra.length;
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
    const total = (key: 'expected' | 'missed' | 'extra' | 'input' | 'output') =>
      own.reduce((sum, run) => sum + run[key], 0);
    return (
      `${model}: верно ${passed} из ${own.length}, ` +
      `в среднем ${average.toFixed(1)} с, дольше всего ${Math.max(...seconds).toFixed(1)} с\n` +
      `  задач ждали ${total('expected')}, пропущено ${total('missed')}, лишних ${total('extra')}; ` +
      `токены: вход ${total('input')}, выход ${total('output')}`
    );
  });
  console.log(`\nИТОГ\n${lines.join('\n')}\n`);
});
