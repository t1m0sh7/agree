import { describe, expect, it } from 'vitest';
import { fixtures } from '@/fixtures';
import { evaluate } from '@/fixtures/evaluate';

// Проверяем саму проверку: живой прогон бесполезен, если он пропускает выдуманный срок.
const [example, noTasks] = fixtures;

const goodAnswer = {
  summary: 'Команда договорилась выпустить первую версию в пятницу.',
  tasks: [
    { title: 'Подготовить макет', assignee: 'Аня', deadline: null },
    { title: 'Проверить форму', assignee: 'Борис', deadline: null },
  ],
};

describe('evaluate', () => {
  it('принимает верный ответ', () => {
    expect(evaluate(goodAnswer, example)).toEqual([]);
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
    expect(evaluate({ ...goodAnswer, tasks: goodAnswer.tasks.slice(0, 1) }, example)).toHaveLength(2);
    expect(
      evaluate({ summary: 'Обсудили конференцию.', tasks: goodAnswer.tasks }, noTasks),
    ).toHaveLength(1);
  });
});
