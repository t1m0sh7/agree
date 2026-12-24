import { test as base, expect, type Page } from '@playwright/test';
import { EXAMPLE_ANSWER, SummaryPage, answer, expectSeen } from './summary-page';

// Что происходит с результатом дальше: история, правка, «Сделано», корзина, фильтры. Все как у гостя.

const TEXT = 'На созвоне договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.';

const test = base.extend<{ app: SummaryPage }>({
  app: async ({ page }, provide) => {
    await page.clock.setFixedTime('2026-12-24T12:00:00'); // четверг, неделя кончается 27-го
    await provide(new SummaryPage(page));
  },
});

type Answer = ReturnType<typeof answer>;

async function openResult(app: SummaryPage, json: Answer | typeof EXAMPLE_ANSWER = EXAMPLE_ANSWER) {
  await app.open((route) => route.fulfill({ json }));
  await app.summarize(TEXT);
  await expect(app.summaryHeading).toBeVisible();
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const doneBox = (page: Page, title: string) => page.getByRole('checkbox', { name: `Сделано: ${title}` });
const pickBox = (page: Page, title: string) => page.getByRole('checkbox', { name: `Выбрать: ${title}` });
const deck = (page: Page) => page.getByRole('toolbar', { name: 'Действия с выбранными' });

test.describe('история', () => {
  test('результат попал в «Историю» и открывается после перезагрузки', async ({ app, page }) => {
    await openResult(app);
    await app.openSection('История');
    await page.reload();

    const row = page.getByRole('link', { name: EXAMPLE_ANSWER.title });
    await expect(row).toContainText('24 декабря');
    await expect(row).toContainText('сделано 0 из 2');
    await row.click();
    await expect(page).toHaveURL(/\/meetings\/.+/);
    await page.reload();

    await expect(page.getByRole('heading', { name: EXAMPLE_ANSWER.title })).toBeVisible();
    await expect(page.getByText(EXAMPLE_ANSWER.summary)).toBeVisible();
    await expect(app.task('Подготовить макет')).toContainText('Аня');
    await expect(app.task('Проверить форму')).toContainText('Борис');
    await button(page, 'Текст встречи').click();
    await expect(page.getByText(TEXT)).toBeVisible();
    expect(app.sent).toHaveLength(1); // второй раз модель не спрашивали
  });

  test('встречу можно переименовать, пустое название не сохраняется', async ({ app, page }) => {
    await openResult(app);
    await app.openSection('История');
    await page.getByRole('link', { name: EXAMPLE_ANSWER.title }).click();
    for (const [typed, expected] of [
      ['Запуск первой версии', 'Запуск первой версии'],
      ['   ', 'Запуск первой версии'],
    ]) {
      await button(page, 'Переименовать').click();
      await page.getByLabel('Название встречи').fill(typed);
      await button(page, 'Сохранить').click();
      await expect(page.getByRole('heading', { name: expected, level: 1 })).toBeVisible();
    }
    await app.openSection('История');
    await page.reload();
    await expect(page.getByRole('link', { name: 'Запуск первой версии' })).toBeVisible();
  });

  test('встречу удаляют только после подтверждения', async ({ app, page }) => {
    await openResult(app);
    await app.openSection('История');
    await page.getByRole('link', { name: EXAMPLE_ANSWER.title }).click();

    await button(page, 'Удалить встречу').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Отмена' }).click();
    await expect(page.getByText(EXAMPLE_ANSWER.summary)).toBeVisible();

    await button(page, 'Удалить встречу').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Удалить' }).click();
    await expect(page).toHaveURL('/history');
    await page.reload();
    await expect(page.getByText('Здесь появятся встречи')).toBeVisible();
  });
});

test.describe('правка задач', () => {
  test('правка видна сразу и после перезагрузки, «Отмена» ничего не меняет', async ({ app, page }) => {
    await openResult(app);
    await button(page, 'Изменить: Подготовить макет').click();
    await page.getByLabel('Что сделать').fill('Черновик, который не сохранят');
    await button(page, 'Отмена').click();
    await expect(app.task('Подготовить макет')).toBeVisible();
    await expect(page.getByText('Черновик, который не сохранят')).toBeHidden();

    await button(page, 'Изменить: Подготовить макет').click();
    await page.getByLabel('Что сделать').fill('Подготовить макет главной');
    await page.getByLabel('Кто делает').fill('Вера');
    await app.setDate('29.12.2026', app.taskDate);
    await page.getByLabel('Как сделать').fill('Взять прошлый макет');
    await button(page, 'Сохранить').click();

    const check = async () => {
      const card = app.task('Подготовить макет главной');
      for (const part of ['Вера', 'до 29 декабря', 'Взять прошлый макет']) await expect(card).toContainText(part);
      await expect(card).not.toContainText('Аня');
      await expect(app.task('Проверить форму')).toContainText('Борис');
    };
    await check();
    await app.openSection('Задачи');
    await page.reload();
    await check();
  });

  for (const [name, press] of [
    ['«Уточнить»', /Подготовить макет\s*нет срока/],
    ['«Изменить»', 'Изменить: Подготовить макет'],
  ] as const) {
    test(`${name} и «Отмена»: карточка плавно раскрывается и сворачивается на своем месте`, async ({ app, page }) => {
      await openResult(app);
      const opener = page.getByRole('button', { name: press });
      await expectSeen(opener);
      await page.waitForTimeout(1000); // карточки пришли и остановились

      /** Порядок карточек и высота первой в каждом кадре, пока идет движение. */
      const watch = () =>
        page.evaluate(
          () =>
            new Promise<{ orders: string[]; heights: number[] }>((resolve) => {
              const list = document.querySelector('ul.list')!;
              const names = new Map([...list.children].map((card, index) => [card.getAttribute('data-key'), index]));
              const orders = new Set<string>();
              const heights = new Set<number>();
              const start = performance.now();
              const frame = () => {
                orders.add([...list.children].map((card) => names.get(card.getAttribute('data-key'))).join());
                heights.add(Math.round(list.firstElementChild!.getBoundingClientRect().height));
                if (performance.now() - start < 1200) requestAnimationFrame(frame);
                else resolve({ orders: [...orders], heights: [...heights] });
              };
              frame();
            }),
        );

      const opening = watch();
      await opener.click();
      const opened = await opening;
      expect(opened.orders).toEqual(['0,1']);
      expect(opened.heights.length, `высоты: ${opened.heights}`).toBeGreaterThan(3); // не прыжок: есть промежуточные кадры
      await expectSeen(page.getByLabel('Что сделать'));

      const closing = watch();
      await button(page, 'Отмена').click();
      const closed = await closing;
      expect(closed.orders).toEqual(['0,1']);
      expect(closed.heights.length, `высоты: ${closed.heights}`).toBeGreaterThan(3); // не прыжок: есть промежуточные кадры
      expect(closed.heights.at(-1)).toBe(opened.heights[0]);
      await expectSeen(button(page, 'Изменить: Подготовить макет'));
      await expect(opener).toBeFocused();
    });
  }

  test('добавленная задача остается, без названия не сохраняется', async ({ app, page }) => {
    await openResult(app);
    await button(page, 'Добавить задачу').click();
    await button(page, 'Сохранить').click();
    await expect(page.getByText('Напишите, что нужно сделать')).toBeVisible();

    await page.getByLabel('Что сделать').fill('Написать тексты');
    await button(page, 'Сохранить').click();
    await expect(app.task('Написать тексты')).toBeVisible();
    await expect(page.getByText('сделано 0 из 3')).toBeVisible();
    // Ответственного и срок не указали: приложение ничего не дописало.
    expect(await app.facts('Написать тексты')).toBe('Написать тексты');

    await app.openSection('Задачи');
    await page.reload();
    await expect(app.task('Написать тексты')).toBeVisible();
  });

  test('«Убрать срок» убирает слова о сроке, для которых нет даты', async ({ app, page }) => {
    await openResult(app, answer([{ title: 'Обновить цены', assignee: 'Марина', deadline: 'после праздников' }]));
    await expect(app.task('Обновить цены')).toContainText('после праздников');
    await button(page, 'Изменить: Обновить цены').click();
    await button(page, 'Убрать срок').click();
    await button(page, 'Сохранить').click();
    await expect(app.task('Обновить цены')).toContainText('Марина');
    await expect(app.task('Обновить цены')).not.toContainText('после праздников');
    await expect(page.getByRole('button', { name: /Обновить цены\s*нет срока/ })).toBeVisible();
  });

  test('срок в форме: пустой остается пустым, Esc и Enter в календаре форму не трогают, дату можно стереть', async ({ app, page }) => {
    await openResult(app);
    await button(page, 'Изменить: Подготовить макет').click();
    await page.getByLabel('Кто делает').fill('Вера');
    await app.taskDate.click();
    await expectSeen(app.calendar);
    await page.keyboard.press('Escape');
    await expect(app.calendar).toBeHidden();
    await expect(page.getByLabel('Кто делает')).toHaveValue('Вера');
    await expect(app.taskDate).not.toContainText(/\d/);
    await button(page, 'Сохранить').click();
    // Календарь открывали, но день не выбирали: сегодняшнее число не приписано.
    await expect(app.task('Подготовить макет')).toContainText('Вера');
    expect(await app.facts('Подготовить макет')).not.toMatch(/\d/);

    await button(page, 'Изменить: Подготовить макет').click();
    await app.setDate('29.12.2026', app.taskDate);
    await expect(app.taskDate).toContainText('29 декабря');
    await button(page, 'Сохранить').click();
    await expect(app.task('Подготовить макет')).toContainText('до 29 декабря');

    await button(page, 'Изменить: Подготовить макет').click();
    await app.setDate('', app.taskDate);
    await expect(app.taskDate).not.toContainText(/\d/);
    await button(page, 'Сохранить').click();
    await expect(app.task('Подготовить макет')).not.toContainText('29 декабря');
    await app.openSection('Задачи');
    await page.reload();
    await expect(app.task('Подготовить макет')).not.toContainText('29 декабря');
  });

  test('«Убрать дату» в календаре стирает срок, второй Esc закрывает форму', async ({ app, page }) => {
    await openResult(app, answer([{ title: 'Обновить цены', deadline: 'до вторника', dueDate: '2026-12-29' }]));
    await button(page, 'Изменить: Обновить цены').click();
    await app.taskDate.click();
    await expectSeen(app.calendar);
    await button(page, 'Убрать дату').click();
    await expect(app.taskDate).toContainText('не выбрана');
    await button(page, 'Сохранить').click();
    await expect(page.getByRole('button', { name: /Обновить цены\s*нет/ })).toBeVisible();
    await expect(app.task('Обновить цены')).not.toContainText(/вторник|29 декабря/);

    await button(page, 'Изменить: Обновить цены').click();
    await app.taskDate.click();
    await expectSeen(app.calendar);
    await page.keyboard.press('Escape');
    await expect(app.calendar).toBeHidden();
    await expect(page.getByLabel('Что сделать')).toBeVisible();
    await page.getByLabel('Что сделать').press('Escape');
    await expect(page.getByLabel('Что сделать')).toBeHidden();
  });

  // Как именно защитить форму, решает интерфейс: оставить обе, спросить, сохранить или не дать открыть вторую.
  for (const [name, other] of [
    ['«Изменить» у другой задачи', 'Изменить: Проверить форму'],
    ['«Добавить задачу»', 'Добавить задачу'],
    ['«Уточнить» в «Осталось уточнить»', /Проверить форму\s*нет срока/],
  ] as const) {
    test(`пока форма открыта, ${name} не стирает введенное`, async ({ app, page }) => {
      const typed = 'Подготовить макет и показать Вере';
      await openResult(app);
      await button(page, 'Изменить: Подготовить макет').click();
      await page.getByLabel('Что сделать').fill(typed);

      const opener = page.getByRole('button', { name: other });
      if ((await opener.isVisible()) && (await opener.isEnabled())) await opener.click();

      await page.waitForTimeout(500); // форма закрывается не мгновенно: проверяем, что стало в итоге
      const fields = page.locator('input[name="title"]');
      const values = await fields.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
      const isKept = values.includes(typed) || (await app.task(typed).count()) > 0;
      expect(isKept, `введенный текст пропал, в полях: ${JSON.stringify(values)}`).toBe(true);
    });
  }

  test('«Сделано» ставится, снимается и сохраняется', async ({ app, page }) => {
    await openResult(app);
    await doneBox(page, 'Подготовить макет').click();
    await expect(doneBox(page, 'Подготовить макет')).toBeChecked();
    await expect(page.getByText('сделано 1 из 2')).toBeVisible();

    await app.openSection('Задачи');
    await page.reload();
    await expect(page.getByText('Открыто 1, сделано 1')).toBeVisible();
    await expect(doneBox(page, 'Подготовить макет')).toBeChecked();
    await expect(doneBox(page, 'Проверить форму')).not.toBeChecked();

    await doneBox(page, 'Подготовить макет').click();
    await page.reload();
    await expect(doneBox(page, 'Подготовить макет')).not.toBeChecked();
  });
});

test.describe('«Осталось уточнить»', () => {
  test('пример из задания: у обеих задач нет срока, «пятница» им не приписана', async ({ app, page }) => {
    await openResult(app);
    const unclear = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Осталось уточнить' }) }).last();
    await expect(unclear.getByRole('button')).toHaveText([/Подготовить макет\s*нет срока/, /Проверить форму\s*нет срока/]);
    await expect(unclear).not.toContainText(/пятниц|ответственн/i);

    // «Уточнить» открывает эту задачу. Срок назвали: напоминание о ней уходит, о второй остается.
    await unclear.getByRole('button', { name: /Подготовить макет/ }).click();
    await expect(page.getByLabel('Что сделать')).toHaveValue('Подготовить макет');
    await expect(app.taskDate).not.toContainText(/\d/);
    await app.setDate('29.12.2026', app.taskDate);
    await button(page, 'Сохранить').click();
    await expect(unclear.getByRole('button')).toHaveText([/Проверить форму/]);
  });

  test('называет, чего именно не хватает, и молчит, если все ясно', async ({ app, page }) => {
    await openResult(
      app,
      answer([
        { title: 'Отправить смету', assignee: 'Марина', deadline: 'до среды', dueDate: '2026-12-30' },
        { title: 'Обновить цены', deadline: 'к концу месяца', dueDate: '2026-12-31' },
        { title: 'Проверить права' },
      ]),
    );
    const heading = page.getByRole('heading', { name: 'Осталось уточнить' });
    const unclear = page.locator('section').filter({ has: heading }).last();
    await expect(unclear.getByRole('button')).toHaveText([
      /Обновить цены\s*нет ответственного/,
      /Проверить права\s*нет ответственного и срока/,
    ]);

    for (const title of ['Обновить цены', 'Проверить права']) await doneBox(page, title).click();
    await expect(heading).toBeHidden();
  });
});

test.describe('корзина', () => {
  test('в корзину, «Вернуть», снова в корзину и удалить навсегда', async ({ app, page }) => {
    await openResult(app);
    await app.openSection('Задачи');

    await button(page, 'Выбрать').click();
    await pickBox(page, 'Подготовить макет').click();
    await deck(page).getByRole('button', { name: 'В корзину' }).click();
    await expect(app.task('Подготовить макет')).toBeHidden();
    await expect(app.task('Проверить форму')).toBeVisible();

    await page.goto('/tasks/trash');
    await pickBox(page, 'Подготовить макет').click();
    await deck(page).getByRole('button', { name: 'Вернуть' }).click();
    await expect(page.getByText('Корзина пуста')).toBeVisible();
    await page.goto('/tasks');
    await expect(app.task('Подготовить макет')).toContainText('Аня');

    await button(page, 'Выбрать').click();
    await pickBox(page, 'Подготовить макет').click();
    await deck(page).getByRole('button', { name: 'В корзину' }).click();
    await expect(app.task('Подготовить макет')).toBeHidden();
    await page.goto('/tasks/trash');
    await pickBox(page, 'Подготовить макет').click();
    await deck(page).getByRole('button', { name: 'Удалить навсегда' }).click();
    const dialog = page.getByRole('dialog', { name: 'Удалить 1 задачу?' });
    await dialog.getByRole('button', { name: 'Отмена' }).click();
    await expect(app.task('Подготовить макет')).toBeVisible();

    await deck(page).getByRole('button', { name: 'Удалить навсегда' }).click();
    await dialog.getByRole('button', { name: 'Удалить' }).click();
    await expect(page.getByText('Корзина пуста')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Корзина пуста')).toBeVisible();
    await page.goto('/tasks');
    await expect(app.task('Проверить форму')).toBeVisible();
    await expect(app.task('Подготовить макет')).toBeHidden();
  });

  test('выделить все сразу, отменить удаление кнопкой в сообщении', async ({ app, page }) => {
    await openResult(app);
    await app.openSection('Задачи');
    await button(page, 'Выбрать').click();
    await deck(page).getByRole('button', { name: 'Все' }).click();
    await expect(deck(page).getByRole('status')).toHaveText(/2/);
    await deck(page).getByRole('button', { name: 'В корзину' }).click();
    await expect(page.getByText('Задач пока нет')).toBeVisible();

    await expect(page.getByText('2 задачи в корзине')).toBeVisible();
    await button(page, 'Вернуть').click();
    await expect(app.task('Подготовить макет')).toBeVisible();
    await expect(app.task('Проверить форму')).toBeVisible();
    await page.reload();
    await expect(app.task('Подготовить макет')).toBeVisible();
  });

  test('задача уходит в корзину из формы правки и пропадает из результата', async ({ app, page }) => {
    await openResult(app);
    await button(page, 'Изменить: Подготовить макет').click();
    await button(page, 'В корзину').click();
    await expect(page.getByText('сделано 0 из 1')).toBeVisible();
    await expect(app.task('Подготовить макет')).toBeHidden();
    await page.goto('/tasks/trash');
    await expect(app.task('Подготовить макет')).toBeVisible();
  });
});

test('фильтр по человеку и числа «Просрочено», «На этой неделе», «Без ответственного»', async ({ app, page }) => {
  await openResult(
    app,
    answer([
      { title: 'Отправить смету', assignee: 'Аня', deadline: 'до понедельника', dueDate: '2026-12-21' },
      { title: 'Подготовить макет', assignee: 'Аня', deadline: 'до воскресенья', dueDate: '2026-12-27' },
      { title: 'Проверить форму', assignee: 'Борис', deadline: 'до понедельника', dueDate: '2026-12-28' },
      { title: 'Обновить цены' },
    ]),
  );
  await app.openSection('Задачи');
  const titles = page.getByRole('main').getByRole('listitem').locator('.t');
  const people = page.getByRole('group', { name: 'Чьи задачи' });
  const periods = page.getByRole('group', { name: 'Какие задачи показать' });
  await expect(titles).toHaveText(['Отправить смету', 'Подготовить макет', 'Проверить форму', 'Обновить цены']);
  await expect(periods.getByRole('button')).toHaveText([/1\s*Просрочено/, /1\s*На этой неделе/, /1\s*Без ответственного/]);

  await people.getByRole('button', { name: /^Аня/ }).click();
  await expect(titles).toHaveText(['Отправить смету', 'Подготовить макет']);
  await page.reload(); // фильтр живет в адресе
  await expect(titles).toHaveText(['Отправить смету', 'Подготовить макет']);

  await periods.getByRole('button', { name: /Просрочено/ }).click();
  await expect(titles).toHaveText(['Отправить смету']);
  await periods.getByRole('button', { name: /Без ответственного/ }).click();
  await expect(titles).toHaveText(['Обновить цены']);
  await people.getByRole('button', { name: /^Борис/ }).click();
  await expect(titles).toHaveText(['Проверить форму']);
  await people.getByRole('button', { name: 'Все', exact: true }).click();
  await expect(titles).toHaveCount(4);
});

test('карточка: просрочено, от кого и по своей инициативе, когда пол неизвестен', async ({ app }) => {
  await openResult(
    app,
    answer([
      { title: 'Отправить смету', assignee: 'Аня', assignedBy: 'Ольга', deadline: 'до воскресенья', dueDate: '2026-12-20' },
      { title: 'Проверить форму', assignee: 'Женя', assignedBy: 'Женя' },
    ]),
  );
  await expect(app.task('Отправить смету')).toContainText('от кого: Ольга');
  await expect(app.task('Отправить смету')).toContainText('просрочено, до 20 декабря');
  await expect(app.task('Проверить форму')).toContainText('по своей инициативе');
  await expect(app.task('Проверить форму')).not.toContainText('просрочено');
  await doneBox(app.page, 'Отправить смету').click();
  await expect(app.task('Отправить смету')).not.toContainText('просрочено'); // сделано: торопить незачем
});

test('390 px: ни на одной странице нет горизонтальной прокрутки, кнопки не уходят за край', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Повторяем, пока не кончится движение: важно, где элементы остановятся.
  const fits = (place: string) => expect.poll(problems, { message: place }).toEqual([]);
  const problems = () =>
    page.evaluate(() => {
      const isScrolledInside = (element: Element | null): boolean =>
        element !== null &&
        element !== document.documentElement &&
        (/auto|scroll/.test(getComputedStyle(element).overflowX) || isScrolledInside(element.parentElement));
      const outside = [...document.querySelectorAll('button, a, input, textarea')]
        .filter((element) => element.checkVisibility() && !element.closest('[inert], [aria-hidden="true"]'))
        .filter((element) => !isScrolledInside(element.parentElement))
        .filter((element) => {
          const { left, right, width } = element.getBoundingClientRect();
          return width > 0 && (left < -1 || right > innerWidth + 1);
        })
        .map((element) => `за краем: ${element.textContent || element.getAttribute('aria-label') || element.tagName}`);
      const extra = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      return extra > 0 ? [`прокрутка ${extra} px`, ...outside] : outside;
    });

  const long = 'Согласовать договор с поставщиком оборудования '.repeat(4).trim();
  await app.open((route) =>
    route.fulfill({
      json: answer(
        [
          { title: long, assignee: 'Константин Константинопольский', assignedBy: 'Александра Преображенская', deadline: 'до конца следующей недели', approach: long, quote: `${long} ${'a'.repeat(80)}` },
          { title: 'Проверить форму', assignee: 'Борис', deadline: 'до среды', dueDate: '2026-12-30' },
        ],
        { title: 'Обсуждение поставок оборудования на весь следующий год', summary: `Адрес https://example.com/${'a'.repeat(120)}` },
      ),
    }),
  );
  await expect(app.submit).toBeVisible();
  await fits('пустая главная');
  await app.summarize(TEXT);
  await expect(app.tasksHeading).toBeVisible();
  await button(page, 'Из разговора').first().click();
  await fits('результат');
  // Список под раскрытой карточкой остановился.
  const moving = () =>
    page.locator('main').evaluate((main) => main.getAnimations({ subtree: true }).filter((item) => item instanceof CSSTransition).length);
  await expect.poll(moving).toBe(0);
  await button(page, 'Изменить: Проверить форму').click();
  await expect(page.getByLabel('Что сделать')).toBeVisible();
  await fits('форма правки');
  await button(page, 'Отмена').click();

  await app.openSection('История');
  await fits('история');
  await page.getByRole('link', { name: /Обсуждение поставок/ }).click();
  await expect(app.summaryHeading).toBeVisible();
  await fits('страница встречи');
  await app.openSection('Задачи');
  await expect(button(page, 'Выбрать')).toBeVisible();
  await fits('задачи');
  await button(page, 'Выбрать').click();
  await pickBox(page, 'Проверить форму').click();
  await fits('выделение');
  await deck(page).getByRole('button', { name: 'В корзину' }).click();
  await page.goto('/tasks/trash');
  await pickBox(page, 'Проверить форму').click();
  await fits('корзина');
});

// Если этот тест упал, e2e собраны с настоящими ключами из .env.local и могли бы писать в живую базу.
test('сборка для e2e не подключена к базе: гостевой режим, вход скрыт', async ({ page, request }) => {
  const csp = (await request.get('/')).headers()['content-security-policy'];
  expect(csp).toMatch(/connect-src 'self'(;|$)/);

  await page.goto('/');
  const menu = page.getByRole('navigation', { name: 'Разделы' });
  await expect(menu.getByRole('link')).toHaveCount(3);
  await expect(menu.getByRole('link', { name: 'Аккаунт' })).toHaveCount(0);
  await page.goto('/login');
  await expect(page.getByText('Вход не подключен')).toBeVisible();
});
