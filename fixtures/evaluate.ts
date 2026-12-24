import type { MeetingSummary, Speaker, Task } from '@/lib/schema';
import type { ExpectedTask, MeetingFixture } from './index';

// Способ начинается с глагола в инфинитиве: «Разбить файл на части». Для русских ответов.
const STARTS_WITH_INFINITIVE = /^[а-яё]+(ть|ти|чь)(ся|сь)?(?![а-яё])/i;

function fits(actual: string | null, expected: RegExp | null): boolean {
  return expected === null ? actual === null : actual !== null && expected.test(actual);
}

/** Сводит задачи модели с ожидаемыми один к одному. Пропущенная договоренность для пользователя хуже лишней. */
export function matchTasks(actual: Task[], expected: ExpectedTask[]) {
  const extra = [...actual];
  const missed: ExpectedTask[] = [];
  const pairs: [Task, ExpectedTask][] = [];
  for (const wanted of expected) {
    const index = extra.findIndex(({ title }) => wanted.title.test(title));
    if (index < 0) missed.push(wanted);
    else pairs.push([extra.splice(index, 1)[0], wanted]);
  }
  return { pairs, missed, extra };
}

function speakerProblems(actual: Speaker[], expected: Speaker[]): string[] {
  const problems: string[] = [];
  for (const { name, gender } of expected) {
    const speaker = actual.find((candidate) => candidate.name === name);
    if (!speaker) problems.push(`нет говорящего ${name}`);
    else if (speaker.gender !== gender) problems.push(`${name}: пол ${speaker.gender}, ожидали ${gender}`);
  }
  if (actual.length > expected.length) {
    problems.push(`говорящих: ${actual.length}, ожидали ${expected.length}`);
  }
  return problems;
}

/** Сравнивает смысл ответа модели с ожиданием. Возвращает список проблем, пустой список значит «все верно». */
export function evaluate(result: MeetingSummary, fixture: MeetingFixture): string[] {
  const problems: string[] = [];

  const { pairs, missed, extra } = matchTasks(result.tasks, fixture.tasks);

  for (const { title } of missed) problems.push(`пропущена задача ${title}`);
  for (const { title } of extra) problems.push(`лишняя задача «${title}»`);

  for (const [task, expected] of pairs) {
    if (!fits(task.assignee, expected.assignee)) {
      problems.push(`«${task.title}»: ответственный ${task.assignee}, ожидали ${expected.assignee}`);
    }
    if (!fits(task.deadline, expected.deadline)) {
      problems.push(`«${task.title}»: срок ${task.deadline}, ожидали ${expected.deadline}`);
    }
    if (expected.dueDate !== undefined && task.dueDate !== expected.dueDate) {
      problems.push(`«${task.title}»: дата ${task.dueDate}, ожидали ${expected.dueDate}`);
    }
    if (!task.quote) problems.push(`«${task.title}»: нет цитаты`);
    if (expected.assignedBy !== undefined && !fits(task.assignedBy, expected.assignedBy)) {
      problems.push(`«${task.title}»: поручил ${task.assignedBy}, ожидали ${expected.assignedBy}`);
    }
    if (expected.approach !== undefined && !fits(task.approach, expected.approach)) {
      problems.push(`«${task.title}»: как сделает ${task.approach}, ожидали ${expected.approach}`);
    }
  }

  for (const { title, approach } of result.tasks) {
    if (approach && fixture.summary.language === 'ru' && !STARTS_WITH_INFINITIVE.test(approach)) {
      problems.push(`«${title}»: способ не с инфинитива: ${approach}`);
    }
  }

  problems.push(...speakerProblems(result.speakers, fixture.speakers));

  const { mentions, language } = fixture.summary;
  const words = result.title.trim().split(/\s+/).length;
  if (words < 2 || words > 5) problems.push(`название встречи из ${words} слов: ${result.title}`);
  if (/[а-яё]/i.test(result.title) !== (language === 'ru')) {
    problems.push(`название не на языке встречи: ${result.title}`);
  }
  if (!result.summary.trim()) problems.push('пустое резюме');
  if (mentions && !mentions.test(result.summary)) problems.push(`в резюме нет ${mentions}`);
  if (/[а-яё]/i.test(result.summary) !== (language === 'ru')) {
    problems.push(`резюме не на языке встречи (${language})`);
  }

  return problems;
}
