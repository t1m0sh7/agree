import { expect, test } from 'vitest';
import { fixtures } from '@/fixtures';
import { evaluate } from '@/fixtures/evaluate';
import { summarizeMeeting } from '@/lib/llm/summarize';

// Настоящие запросы к модели. Запуск: npm run eval:live
test.each(fixtures)('$name', async (fixture) => {
  const result = await summarizeMeeting(fixture.transcript);
  console.log(`\n${fixture.name}\n${JSON.stringify(result, null, 2)}`);

  expect(evaluate(result, fixture)).toEqual([]);
});
