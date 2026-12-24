import { test as base, expect } from '@playwright/test';
import { EXAMPLE_ANSWER, SummaryPage, apiError } from './summary-page';

const test = base.extend<{ app: SummaryPage }>({
  app: async ({ page }, provide) => provide(new SummaryPage(page)),
});

const EXAMPLE_TEXT =
  'Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.';
const OWN_TEXT = 'Мои заметки: созвонились с поставщиком.';
const EMPTY_MESSAGE = 'Вставьте текст встречи, чтобы получить резюме';
const NO_TASKS_MESSAGE = 'На встрече не договорились о конкретных задачах';

test.describe('ввод', () => {
  for (const [name, text] of [
    ['пустое поле', ''],
    ['только пробелы', '  \n\t  '],
  ]) {
    test(`${name}: подсказка, фокус в поле, запрос не ушел`, async ({ app, page }) => {
      await app.open();
      await app.summarize(text);

      await expect(page.getByText(EMPTY_MESSAGE)).toBeVisible();
      await expect(app.input).toBeFocused();
      await expect(app.loading).toBeHidden();
      expect(app.sent).toEqual([]);
    });
  }

  test('на символ больше лимита: сообщение, запрос не ушел', async ({ app, page }) => {
    await app.open();
    await app.input.fill('а'.repeat(100_001));
    await app.input.press('Control+Enter');

    await expect(page.getByText(/слишком длинн|сократите|превыша/i).first()).toBeVisible();
    await expect(app.loading).toBeHidden();
    expect(app.sent).toEqual([]);
  });

  test('ровно 100 000 символов отправляются', async ({ app }) => {
    await app.open();
    await app.summarize('а'.repeat(100_000));

    await expect(app.summaryHeading).toBeVisible();
    expect(app.sent[0]).toHaveLength(100_000);
  });

  test('Ctrl+Enter в поле запускает обработку', async ({ app }) => {
    await app.open();
    await app.input.fill(EXAMPLE_TEXT);
    await app.input.press('Control+Enter');

    await expect(app.summaryHeading).toBeVisible();
    expect(app.sent).toEqual([EXAMPLE_TEXT]);
  });

  test('«Вставить пример» в пустом поле подставляет текст из задания без вопроса', async ({ app }) => {
    await app.open();
    await app.insertExample.click();

    await expect(app.input).toHaveValue(EXAMPLE_TEXT);
    await expect(app.keepOwnText).toBeHidden();
  });

  test('пример поверх своего текста: «Оставить мой текст» ничего не меняет', async ({ app }) => {
    await app.open();
    await app.input.fill(OWN_TEXT);
    await app.insertExample.click();

    // Пока пользователь не ответил, его текст на месте.
    await expect(app.keepOwnText).toBeVisible();
    await expect(app.input).toHaveValue(OWN_TEXT);

    await app.keepOwnText.click();
    await expect(app.keepOwnText).toBeHidden();
    await expect(app.input).toHaveValue(OWN_TEXT);
  });

  test('пример поверх своего текста: «Заменить» вставляет пример', async ({ app }) => {
    await app.open();
    await app.input.fill(OWN_TEXT);
    await app.insertExample.click();
    await app.replaceOwnText.click();

    await expect(app.input).toHaveValue(EXAMPLE_TEXT);
    await expect(app.replaceOwnText).toBeHidden();
  });
});

test.describe('загрузка и результат', () => {
  test('пока ждем ответ, видна загрузка и кнопка заблокирована', async ({ app, page }) => {
    let respond = () => {};
    const ready = new Promise<void>((resolve) => (respond = resolve));
    await app.open(async (route) => {
      await ready;
      await route.fulfill({ json: EXAMPLE_ANSWER });
    });
    await app.summarize(EXAMPLE_TEXT);

    await expect(app.loading).toBeVisible();
    // Подпись кнопки на время загрузки может поменяться, поэтому ищем ее по типу действия.
    await expect(page.getByRole('button', { name: /Сделать резюме|Обрабатываем/ })).toBeDisabled();
    // Повторный запуск с клавиатуры тоже не должен отправить второй запрос.
    await app.input.press('Control+Enter');

    respond();
    await expect(app.summaryHeading).toBeVisible();
    await expect(app.loading).toBeHidden();
    await expect(app.submit).toBeEnabled();
    expect(app.sent).toHaveLength(1);
  });

  test('пример: два раздела, сроки у задач не показаны', async ({ app, page }) => {
    await app.open();
    await app.summarize(EXAMPLE_TEXT);

    await expect(app.summaryHeading).toBeVisible();
    await expect(page.getByText(EXAMPLE_ANSWER.summary)).toBeVisible();
    await expect(app.tasksHeading).toBeVisible();
    await expect(app.task('Подготовить макет')).toContainText('Аня');
    await expect(app.task('Проверить форму')).toContainText('Борис');
    for (const title of ['Подготовить макет', 'Проверить форму']) {
      await expect(app.task(title)).not.toContainText(/пятниц|срок|не указан|null/i);
    }
  });

  test('ответственный и срок показаны только там, где их назвали', async ({ app, page }) => {
    await app.open((route) =>
      route.fulfill({
        json: {
          title: 'Обсуждение планов',
          summary: 'Обсудили запуск магазина.',
          speakers: [],
          tasks: [
            { title: 'Отправить смету', assignee: 'Марина', deadline: 'до среды', assignedBy: null, approach: null, dueDate: null, quote: null },
            { title: 'Обновить цены', assignee: null, deadline: 'к концу месяца', assignedBy: null, approach: null, dueDate: null, quote: null },
            { title: 'Проверить права', assignee: null, deadline: null, assignedBy: null, approach: null, dueDate: null, quote: null },
          ],
        },
      }),
    );
    await app.summarize('Обсудили запуск магазина');

    await expect(app.task('Отправить смету')).toContainText('Марина');
    await expect(app.task('Отправить смету')).toContainText('до среды');
    await expect(app.task('Обновить цены')).toContainText('к концу месяца');
    await expect(app.task('Обновить цены')).not.toContainText(/ответственн|не указан|null/i);
    await expect(app.task('Проверить права')).toHaveText(/^\s*Проверить права\s*$/);
    await expect(page.getByText(NO_TASKS_MESSAGE)).toBeHidden();
  });

  test('если задач не было, приложение прямо об этом говорит', async ({ app, page }) => {
    await app.open((route) =>
      route.fulfill({ json: { title: 'Обсуждение планов', summary: 'Обменялись впечатлениями.', speakers: [], tasks: [] } }),
    );
    await app.summarize('Поговорили о конференции');

    await expect(page.getByText('Обменялись впечатлениями.')).toBeVisible();
    await expect(app.tasksHeading).toBeVisible();
    await expect(page.getByText(NO_TASKS_MESSAGE)).toBeVisible();
  });

  test('«Скопировать» кладет в буфер резюме и задачи', async ({ app, page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await app.open((route) =>
      route.fulfill({
        json: {
          title: 'Обсуждение планов',
          summary: 'Обсудили запуск.',
          speakers: [],
          tasks: [
            { title: 'Отправить смету', assignee: 'Марина', deadline: 'до среды', assignedBy: null, approach: null, dueDate: null, quote: null },
            { title: 'Обновить цены', assignee: null, deadline: null, assignedBy: null, approach: null, dueDate: null, quote: null },
          ],
        },
      }),
    );
    await app.summarize('Обсудили запуск');
    await page.getByRole('button', { name: 'Скопировать' }).click();

    await expect(page.getByRole('button', { name: 'Скопировано' })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    for (const part of ['Обсудили запуск.', 'Отправить смету', 'Марина', 'до среды', 'Обновить цены']) {
      expect(copied).toContain(part);
    }
    expect(copied).not.toMatch(/null|undefined|не указан/i);
  });

  test('буфер обмена недоступен: понятное сообщение, результат на месте', async ({ app, page }) => {
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () =>
        Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError'));
    });
    await app.open();
    await app.summarize(EXAMPLE_TEXT);
    await page.getByRole('button', { name: 'Скопировать' }).click();

    await expect(page.getByText(/Не удалось скопировать.*вручную/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Скопировано' })).toBeHidden();
    await expect(page.getByText(/denied|NotAllowed/i)).toBeHidden();
    await expect(page.getByText(EXAMPLE_ANSWER.summary)).toBeVisible();
  });
});

test.describe('устаревший результат', () => {
  test('пометка есть, только пока текст отличается от обработанного', async ({ app }) => {
    await app.open();
    await app.summarize(EXAMPLE_TEXT);
    await expect(app.summaryHeading).toBeVisible();
    await expect(app.outdated).toBeHidden();

    await app.input.fill(`${EXAMPLE_TEXT} Вера напишет тексты.`);
    await expect(app.outdated).toBeVisible();
    await expect(app.summaryHeading).toBeVisible();

    await app.input.fill(EXAMPLE_TEXT);
    await expect(app.outdated).toBeHidden();
  });

  test('новый запрос убирает прошлый результат, после ошибки он не возвращается', async ({
    app,
    page,
  }) => {
    let fail = () => {};
    const ready = new Promise<void>((resolve) => (fail = resolve));
    await app.open(async (route, attempt) => {
      if (attempt === 1) return route.fulfill({ json: EXAMPLE_ANSWER });
      await ready;
      await route.fulfill({ status: 502, json: apiError('llm_failed', 'Не получилось обработать') });
    });
    await app.summarize(EXAMPLE_TEXT);
    await expect(page.getByText(EXAMPLE_ANSWER.summary)).toBeVisible();

    await app.summarize(OWN_TEXT);
    await expect(app.loading).toBeVisible();
    await expect(page.getByText(EXAMPLE_ANSWER.summary)).toBeHidden();

    fail();
    await expect(app.alert).toBeVisible();
    await expect(page.getByText(EXAMPLE_ANSWER.summary)).toBeHidden();
    await expect(app.task('Подготовить макет')).toBeHidden();
    await expect(app.outdated).toBeHidden();
    await expect(app.input).toHaveValue(OWN_TEXT);
  });
});

// На медленной сети страница видна раньше, чем начинает работать React.
test.describe('до загрузки скриптов', () => {
  test('вставленный текст не теряется и отправляется', async ({ app }) => {
    const loadScripts = await app.openBeforeHydration();
    await app.input.fill(EXAMPLE_TEXT);
    // Счетчик не ожил: значит, скрипты действительно задержаны.
    await expect(app.counter).toHaveText(/^\s*0 \//);

    loadScripts();
    await expect(app.counter).toHaveText(new RegExp(`^\\s*${EXAMPLE_TEXT.length} /`));
    await expect(app.input).toHaveValue(EXAMPLE_TEXT);

    await app.submit.click();
    await expect(app.summaryHeading).toBeVisible();
    expect(app.sent).toEqual([EXAMPLE_TEXT]);
  });

  test('ранний клик по кнопке не перезагружает страницу и не стирает текст', async ({ app, page }) => {
    let documents = 0;
    page.on('request', (request) => {
      if (request.isNavigationRequest()) documents += 1;
    });
    const loadScripts = await app.openBeforeHydration();
    await app.input.fill(EXAMPLE_TEXT);
    await app.submit.click();

    loadScripts();
    await expect(app.counter).toHaveText(new RegExp(`^\\s*${EXAMPLE_TEXT.length} /`));
    await expect(app.input).toHaveValue(EXAMPLE_TEXT);
    expect(documents).toBe(1);
  });
});

test.describe('фокус', () => {
  test('после запуска с кнопки фокус в области ответа', async ({ app }) => {
    let respond = () => {};
    const ready = new Promise<void>((resolve) => (respond = resolve));
    await app.open(async (route) => {
      await ready;
      await route.fulfill({ json: EXAMPLE_ANSWER });
    });
    await app.summarize(EXAMPLE_TEXT);
    await expect(app.focused.getByText(/Обрабатываем/)).toBeVisible();

    respond();
    await expect(app.focused.getByRole('heading', { name: 'Резюме встречи' })).toBeVisible();
  });

  test('после «Повторить» фокус в области ответа', async ({ app }) => {
    await app.open((route, attempt) =>
      attempt === 1
        ? route.fulfill({ status: 502, json: apiError('llm_failed', 'Не получилось обработать') })
        : route.fulfill({ json: EXAMPLE_ANSWER }),
    );
    await app.summarize(EXAMPLE_TEXT);
    await app.retry.click();

    await expect(app.focused.getByRole('heading', { name: 'Резюме встречи' })).toBeVisible();
  });

  test('после Ctrl+Enter фокус остается в поле', async ({ app }) => {
    await app.open();
    await app.input.fill(EXAMPLE_TEXT);
    await app.input.press('Control+Enter');

    await expect(app.summaryHeading).toBeVisible();
    await expect(app.input).toBeFocused();
  });
});

test.describe('ошибки', () => {
  test('сообщение сервера, текст сохранен, «Повторить» отправляет его снова', async ({ app }) => {
    const message = 'Не получилось обработать, попробуйте еще раз';
    await app.open((route, attempt) =>
      attempt === 1
        ? route.fulfill({ status: 502, json: apiError('llm_failed', message) })
        : route.fulfill({ json: EXAMPLE_ANSWER }),
    );
    await app.summarize(EXAMPLE_TEXT);

    await expect(app.alert).toContainText(message);
    await expect(app.input).toHaveValue(EXAMPLE_TEXT);

    await app.retry.click();
    await expect(app.summaryHeading).toBeVisible();
    await expect(app.alert).toBeHidden();
    await expect(app.input).toHaveValue(EXAMPLE_TEXT);
    expect(app.sent).toEqual([EXAMPLE_TEXT, EXAMPLE_TEXT]);
  });

  test('обрыв сети: понятное сообщение и повтор', async ({ app }) => {
    await app.open((route, attempt) =>
      attempt === 1 ? route.abort('internetdisconnected') : route.fulfill({ json: EXAMPLE_ANSWER }),
    );
    await app.summarize(EXAMPLE_TEXT);

    await expect(app.alert).toContainText(
      'Не удалось связаться с сервером. Проверьте интернет и попробуйте еще раз',
    );
    await expect(app.input).toHaveValue(EXAMPLE_TEXT);

    await app.retry.click();
    await expect(app.summaryHeading).toBeVisible();
  });

  test('сервер молчит: через две минуты клиент прекращает ждать', async ({ app, page }) => {
    await page.clock.install();
    await app.open(() => new Promise(() => {}));
    await app.summarize(EXAMPLE_TEXT);
    await expect(app.loading).toBeVisible();

    // Раньше сдаваться нельзя: сервер сам отвечает ошибкой на 110-й секунде.
    await page.clock.fastForward('01:55');
    await expect(app.loading).toBeVisible();
    await expect(app.alert).toBeHidden();

    await page.clock.fastForward('00:06');
    await expect(app.alert).toBeVisible();
    await expect(app.retry).toBeVisible();
    await expect(app.input).toHaveValue(EXAMPLE_TEXT);
  });

  // Так отвечает хостинг, когда падает сама функция: наш формат ошибки до клиента не доходит.
  for (const [name, status, body] of [
    ['HTML вместо JSON', 504, '<html><body>FUNCTION_INVOCATION_TIMEOUT</body></html>'],
    ['успешный ответ неверной формы', 200, '{"summary":42}'],
  ] as const) {
    test(`${name}: человеческое сообщение без технических деталей`, async ({ app }) => {
      await app.open((route) => route.fulfill({ status, body }));
      await app.summarize(EXAMPLE_TEXT);

      await expect(app.alert).toContainText(/[а-яё]{3,}/i);
      await expect(app.alert).not.toContainText(/html|FUNCTION|JSON|Unexpected|Error|undefined|zod/i);
      await expect(app.retry).toBeVisible();
      await expect(app.input).toHaveValue(EXAMPLE_TEXT);
    });
  }
});

test('на телефоне все помещается по ширине', async ({ app, page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await app.open((route) =>
    route.fulfill({
      json: {
        title: 'Обсуждение планов',
        summary: `Обсудили адрес https://example.com/${'a'.repeat(120)}`,
        speakers: [],
        tasks: [
          { title: 'Согласовать '.repeat(12), assignee: 'Константин Константинопольский', deadline: 'до конца следующей недели', assignedBy: null, approach: null, dueDate: null, quote: null },
        ],
      },
    }),
  );
  const overflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  await expect(app.submit).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);

  await app.summarize(EXAMPLE_TEXT);
  await expect(app.tasksHeading).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);
});

test('заголовки безопасности на странице и в API', async ({ request }) => {
  for (const response of [await request.get('/'), await request.post('/api/summarize')]) {
    const headers = response.headers();
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    // Нужен только для next dev, в сборку попасть не должен.
    expect(headers['content-security-policy']).not.toContain('unsafe-eval');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('no-referrer');
  }
});

test('CSP не мешает странице, но не пускает чужие адреса', async ({ app, page }) => {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) violations.push(message.text());
  });
  await app.open();
  await app.summarize(EXAMPLE_TEXT);
  await expect(app.summaryHeading).toBeVisible();
  // Свои шрифты загрузились: next/font раздает их с нашего адреса.
  const fonts = await page.evaluate(async () =>
    [...(await document.fonts.ready)].filter((font) => font.status === 'loaded').length,
  );
  expect(fonts).toBeGreaterThan(0);
  expect(violations).toEqual([]);

  // Проверка самой проверки: нарушение CSP действительно попадает в список.
  await page.evaluate(() => fetch('https://example.com/').catch(() => {}));
  await expect.poll(() => violations.length).toBeGreaterThan(0);
});

// Единственный тест без подмены: собранное приложение само проверяет ввод. До модели дело не доходит.
test('сервер отклоняет пустой текст', async ({ request }) => {
  const response = await request.post('/api/summarize', { data: { transcript: '   ' } });

  expect(response.status()).toBe(400);
  expect((await response.json()).error.code).toBe('empty_transcript');
});
