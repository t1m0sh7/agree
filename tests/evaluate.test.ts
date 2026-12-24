import { describe, expect, it } from 'vitest';
import { fixtures } from '@/fixtures';
import { evaluate } from '@/fixtures/evaluate';

// Проверяем саму проверку: живой прогон бесполезен, если он пропускает выдуманный срок.
const [example, noTasks, , eventDates] = fixtures;
const manager = fixtures.find(({ transcript }) => transcript.includes('Дима'))!;

const found = { dueDate: null, quote: 'Слова со встречи' };
const unsaid = { assignedBy: null, approach: null, ...found };

const goodAnswer = {
  title: 'Обсуждение планов',
  summary: 'Команда договорилась выпустить первую версию в пятницу.',
  speakers: [],
  tasks: [
    { title: 'Подготовить макет', assignee: 'Аня', deadline: null, ...unsaid },
    { title: 'Проверить форму', assignee: 'Борис', deadline: null, ...unsaid },
  ],
};

describe('evaluate', () => {
  it('принимает верный ответ', () => {
    expect(evaluate(goodAnswer, example)).toEqual([]);
  });

  it('не путает «Исправить вход» с проверкой прав: верный ответ живой модели проходит', () => {
    const answer = {
      title: 'Обсуждение планов',
      summary: 'Релиз назначили на 20 января, демо для инвесторов будет в четверг в 15:00.',
      speakers: [],
      tasks: [
        { title: 'Собрать презентацию', assignee: 'Катя', deadline: null, ...unsaid },
        { title: 'Исправить вход по почте', assignee: 'Денис', deadline: 'до вторника', ...unsaid },
        { title: 'Проверить права доступа', assignee: 'Тимур', deadline: null, ...unsaid },
      ],
    };
    expect(evaluate(answer, eventDates)).toEqual([]);
  });

  it('ловит «пятницу», приписанную задаче', () => {
    const [anya, boris] = goodAnswer.tasks;
    const problems = evaluate(
      { ...goodAnswer, tasks: [{ ...anya, deadline: 'в пятницу' }, boris] },
      example,
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('срок в пятницу');
  });

  it('ловит чужого ответственного', () => {
    const [anya, boris] = goodAnswer.tasks;
    const problems = evaluate(
      { ...goodAnswer, tasks: [anya, { ...boris, assignee: 'Аня' }] },
      example,
    );
    expect(problems).toHaveLength(1);
  });

  it('ловит потерянную и лишнюю задачу', () => {
    expect(evaluate({ ...goodAnswer, tasks: goodAnswer.tasks.slice(0, 1) }, example)).toEqual([
      'пропущена задача /(^|\\s)форм/i',
    ]);
    expect(
      evaluate({ title: 'Обсуждение планов', summary: 'Обсудили конференцию.', speakers: noTasks.speakers, tasks: goodAnswer.tasks }, noTasks),
    ).toEqual(['лишняя задача «Подготовить макет»', 'лишняя задача «Проверить форму»']);
  });

  describe('кто поручил, как сделает, кто говорит', () => {
    const file = { title: 'Починить загрузку файлов', assignee: 'Дима', deadline: null, assignedBy: 'Оксана', approach: 'Разбить файл на части', ...found };
    const list = { title: 'Прислать список изменений', assignee: 'Дима', deadline: 'до четверга', assignedBy: 'Оксана', approach: null, ...found, dueDate: '2026-01-29' };
    const call = { title: 'Позвонить клиенту', assignee: 'Оксана', deadline: null, ...unsaid };
    const answer = { title: 'Обсуждение планов', summary: 'Обсудили релиз.', speakers: manager.speakers, tasks: [file, list, call] };

    it('принимает верный ответ', () => {
      expect(evaluate(answer, manager)).toEqual([]);
    });

    it.each([
      ['потерян тот, кто поручил', { ...answer, tasks: [{ ...file, assignedBy: null }, list, call] }],
      ['поручение приписано вызвавшемуся', { ...answer, tasks: [file, list, { ...call, assignedBy: 'Дима' }] }],
      ['потерян способ', { ...answer, tasks: [{ ...file, approach: null }, list, call] }],
      ['способ не с инфинитива', { ...answer, tasks: [{ ...file, approach: 'Разобьет файл на части' }, list, call] }],
      ['выдуман способ', { ...answer, tasks: [file, { ...list, approach: 'Собрать из трекера' }, call] }],
      ['нет цитаты', { ...answer, tasks: [{ ...file, quote: null }, list, call] }],
      ['неверная дата', { ...answer, tasks: [file, { ...list, dueDate: null }, call] }],
      ['неверный пол', { ...answer, speakers: [manager.speakers[0], { name: 'Дима', gender: null }] }],
      ['лишний говорящий', { ...answer, speakers: [...manager.speakers, { name: 'Виктор', gender: null }] }],
      ['потерян говорящий', { ...answer, speakers: manager.speakers.slice(0, 1) }],
    ])('ловит: %s', (_name, wrong) => {
      expect(evaluate(wrong, manager)).toHaveLength(1);
    });
  });
});
