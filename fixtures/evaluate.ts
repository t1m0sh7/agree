import type { MeetingSummary } from '@/lib/schema';
import type { MeetingFixture } from './index';

function fits(actual: string | null, expected: RegExp | null): boolean {
  return expected === null ? actual === null : actual !== null && expected.test(actual);
}

/** Сравнивает смысл ответа модели с ожиданием. Возвращает список проблем, пустой список значит «все верно». */
export function evaluate(result: MeetingSummary, fixture: MeetingFixture): string[] {
  const problems: string[] = [];

  if (result.tasks.length !== fixture.tasks.length) {
    problems.push(`задач: ${result.tasks.length}, ожидали ${fixture.tasks.length}`);
  }

  for (const expected of fixture.tasks) {
    const task = result.tasks.find(({ title }) => expected.title.test(title));
    if (!task) {
      problems.push(`нет задачи ${expected.title}`);
      continue;
    }
    if (!fits(task.assignee, expected.assignee)) {
      problems.push(`«${task.title}»: ответственный ${task.assignee}, ожидали ${expected.assignee}`);
    }
    if (!fits(task.deadline, expected.deadline)) {
      problems.push(`«${task.title}»: срок ${task.deadline}, ожидали ${expected.deadline}`);
    }
  }

  const { mentions, language } = fixture.summary;
  if (!result.summary.trim()) problems.push('пустое резюме');
  if (mentions && !mentions.test(result.summary)) problems.push(`в резюме нет ${mentions}`);
  if (/[а-яё]/i.test(result.summary) !== (language === 'ru')) {
    problems.push(`резюме не на языке встречи (${language})`);
  }

  return problems;
}
