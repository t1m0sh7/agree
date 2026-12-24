import { test as base, expect } from '@playwright/test';
import { EXAMPLE_ANSWER, SummaryPage, answer, apiError, expectSeen } from './summary-page';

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
  test('вместе с текстом уходит дата встречи: сегодня или выбранная', async ({ app, page }) => {
    await page.clock.setFixedTime('2026-12-24T12:00:00');
    await app.open();
    await app.input.fill(EXAMPLE_TEXT);
    await expect(page.getByLabel('Дата встречи')).toHaveValue('2026-12-24');
    await app.submit.click();
    await expect(app.summaryHeading).toBeVisible();

    await page.getByRole('button', { name: 'Разобрать другую встречу' }).click();
    await expect(app.input).toHaveValue('');
    await page.getByLabel('Дата встречи').fill('2026-12-21');
    await app.summarize(OWN_TEXT);
    await expect(app.summaryHeading).toBeVisible();
    expect(app.sent).toEqual([EXAMPLE_TEXT, OWN_TEXT]);
    expect(app.sentDates).toEqual(['2026-12-24', '2026-12-21']);
  });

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
    // Ни ответственного, ни срока не назвали: на карточке только название.
    expect(await app.facts('Проверить права')).toBe('Проверить права');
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

  test('«Скопировать итоги» кладет в буфер сообщение по людям', async ({ app, page, context, browserName }) => {
    // Прочитать буфер из теста разрешает только Chromium. В других браузерах проверяем, что запись удалась.
    const canRead = browserName === 'chromium';
    if (canRead) await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.clock.setFixedTime('2026-12-24T12:00:00');
    await app.open((route) =>
      route.fulfill({
        json: answer(
          [
            { title: 'Отправить смету', assignee: 'Марина', deadline: 'до среды', dueDate: '2026-12-30' },
            { title: 'Обновить цены' },
            { title: 'Позвонить в банк', assignee: 'Марина', deadline: 'после праздников' },
          ],
          { summary: 'Обсудили запуск.' },
        ),
      }),
    );
    await app.summarize('Обсудили запуск');
    await app.copy.click();
    await expect(app.copied).toBeVisible();
    if (!canRead) return;

    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied.replaceAll('\r\n', '\n')).toBe(
      [
        'Обсуждение планов, 24 декабря',
        'Обсудили запуск.',
        'Марина:\n- Отправить смету, до 30 декабря\n- Позвонить в банк, после праздников',
        'Пока без ответственного:\n- Обновить цены',
        'Если что-то не так, поправьте',
      ].join('\n\n'),
    );
  });

  test('буфер обмена недоступен: понятное сообщение, результат на месте', async ({ app, page }) => {
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () =>
        Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError'));
    });
    await app.open();
    await app.summarize(EXAMPLE_TEXT);
    await app.copy.click();

    await expect(page.getByText(/Не удалось скопировать.*вручную/)).toBeVisible();
    await expect(app.copied).toBeHidden();
    await expect(page.getByText(/denied|NotAllowed/i)).toBeHidden();
    await expect(page.getByText(EXAMPLE_ANSWER.summary)).toBeVisible();
  });
});

test('второй разбор подряд: результат снова виден на самом деле', async ({ app, page }) => {
  await app.open((route, attempt) =>
    route.fulfill({
      json:
        attempt === 1
          ? EXAMPLE_ANSWER
          : answer([{ title: 'Позвонить поставщику', assignee: 'Вера' }], { summary: 'Поставка начнется в январе.' }),
    }),
  );
  await app.summarize(EXAMPLE_TEXT);
  await expectSeen(page.getByText(EXAMPLE_ANSWER.summary));

  await page.getByRole('button', { name: 'Разобрать другую встречу' }).click();
  await expect(app.summaryHeading).toBeHidden();
  await expect(app.input).toHaveValue('');
  await app.summarize(OWN_TEXT);

  await expectSeen(page.getByText('Поставка начнется в январе.'));
  await expectSeen(app.tasksHeading);
  await expectSeen(app.task('Позвонить поставщику'));
  await expectSeen(app.copy);
  await expect(page.getByText(EXAMPLE_ANSWER.summary)).toBeHidden();
});

test('текст в поле остается после перехода в «Историю» и обратно', async ({ app, page }) => {
  await app.open();
  await app.input.fill(OWN_TEXT);
  const menu = page.getByRole('navigation', { name: 'Разделы' });
  await menu.getByRole('link', { name: 'История' }).click();
  await expect(page.getByRole('heading', { name: 'История', level: 1 })).toBeVisible();
  await menu.getByRole('link', { name: 'Новая встреча' }).click();

  await expect(app.input).toHaveValue(OWN_TEXT);
  await app.submit.click();
  await expect(app.summaryHeading).toBeVisible();
  expect(app.sent).toEqual([OWN_TEXT]);
});

for (const [name, wrong] of [
  ['1999 года', '1999-12-31'],
  ['пустая', ''],
]) {
  test(`дата встречи ${name}: понятно, что исправить, текст на месте, запрос не ушел`, async ({ app, page }) => {
    const date = page.getByLabel('Дата встречи');
    await app.open();
    await app.input.fill(EXAMPLE_TEXT);
    await date.fill(wrong);
    await app.submit.click();

    await expect(app.alert).toHaveText('Проверьте дату встречи');
    await expect(date).toBeFocused();
    await expect(app.input).toHaveValue(EXAMPLE_TEXT);
    expect(app.sent).toEqual([]);

    // Дату можно поправить, не начиная заново.
    await date.fill('2026-12-24');
    await expect(app.alert).toBeHidden();
    await app.submit.click();
    await expect(app.summaryHeading).toBeVisible();
    expect(app.sentDates).toEqual(['2026-12-24']);
  });
}

test('ушли со страницы во время обработки: результат все равно попадет в «Историю»', async ({ app, page }) => {
  let respond = () => {};
  const ready = new Promise<void>((resolve) => (respond = resolve));
  await app.open(async (route) => {
    await ready;
    await route.fulfill({ json: EXAMPLE_ANSWER });
  });
  await app.summarize(EXAMPLE_TEXT);
  await expect(app.loading).toBeVisible();
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('link', { name: 'История' }).click();
  await expect(page.getByText('Здесь появятся встречи')).toBeVisible();

  respond();
  await expect(page.getByText(`Готово: «${EXAMPLE_ANSWER.title}» в истории`)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: EXAMPLE_ANSWER.title })).toBeVisible();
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
  // Событие браузера, а не текст в консоли: его одинаково отправляют Chromium, Firefox и WebKit.
  await page.addInitScript(() => {
    const blocked: string[] = [];
    Object.assign(window, { blocked });
    document.addEventListener('securitypolicyviolation', (event) => blocked.push(event.blockedURI));
  });
  const violations = () => page.evaluate(() => (window as unknown as { blocked: string[] }).blocked);
  await app.open();
  await app.summarize(EXAMPLE_TEXT);
  await expect(app.summaryHeading).toBeVisible();
  // Свои шрифты загрузились: next/font раздает их с нашего адреса.
  const fonts = await page.evaluate(async () =>
    [...(await document.fonts.ready)].filter((font) => font.status === 'loaded').length,
  );
  expect(fonts).toBeGreaterThan(0);
  // zod один раз пробует, разрешен ли eval, и на отказ переходит на обычный код. Другого быть не должно.
  expect((await violations()).filter((uri) => uri !== 'eval')).toEqual([]);

  // Проверка самой проверки: нарушение CSP действительно попадает в список.
  await page.evaluate(() => fetch('https://example.com/').catch(() => {}));
  await expect.poll(violations).toContainEqual(expect.stringContaining('https://example.com'));
});

// Единственный тест без подмены: собранное приложение само проверяет ввод. До модели дело не доходит.
test('сервер отклоняет пустой текст', async ({ request }) => {
  const response = await request.post('/api/summarize', { data: { transcript: '   ' } });

  expect(response.status()).toBe(400);
  expect((await response.json()).error.code).toBe('empty_transcript');
});
