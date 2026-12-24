import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { EXAMPLE_ANSWER, SummaryPage, apiError, expectSeen } from './summary-page';

// Главный экран вокруг поля: файл, календарь, тема и то, как блоки сворачиваются и встают на место.

const test = base.extend<{ app: SummaryPage }>({
  app: async ({ page }, provide) => {
    await page.clock.setFixedTime('2026-12-24T12:00:00');
    await provide(new SummaryPage(page));
  },
});

const OWN_TEXT = 'Мои заметки: созвонились с поставщиком.';
const FILE_TEXT = 'Аня: подготовлю макёт — к среде.\nБорис: «Проверю форму»';
const FAILURE = apiError('llm_failed', 'Не получилось обработать текст. Попробуйте еще раз');

/** Все ли на месте: ничего не обрезано, не наложено, не прозрачно и не слиплось. */
const layoutProblems = (page: Page) =>
  page.evaluate(() => {
    const problems: string[] = [];
    const name = (element: Element) => element.className || element.textContent!.trim();
    const box = (element: Element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      // Отступ под вопросом входит в его блок, а мерить надо от самих слов.
      const space = element.matches('.ask') ? parseFloat(getComputedStyle(element).paddingBottom) : 0;
      return { left, right, top, bottom: bottom - space, height: bottom - top };
    };
    const opacity = (element: Element | null): number =>
      element ? Number(getComputedStyle(element).opacity) * opacity(element.parentElement) : 1;

    for (const fold of document.querySelectorAll<HTMLElement>('main .fold')) {
      const inner = fold.firstElementChild!;
      if (fold.inert) {
        if (box(fold).height > 1) problems.push(`закрытый блок занимает место: ${box(fold).height}px`);
      } else if (inner.scrollHeight > box(fold).height + 8) {
        // 8 px: у ссылок карточки невидимая зона нажатия чуть выходит за блок, самого текста там нет.
        problems.push(`обрезано: ${inner.textContent}, видно ${box(fold).height} из ${inner.scrollHeight}px`);
      }
    }

    const blocks = [
      ...document.querySelectorAll(
        'main .ask, .composer, main .strip, .date-button, .example-link, .fail p, .fail button, .waiting > *, .results > :not(.fold), .results > .fold > div > *',
      ),
    ].filter((element) => element.checkVisibility() && !element.closest('[inert]'));
    for (const [index, one] of blocks.entries()) {
      if (opacity(one) < 0.99) problems.push(`прозрачность ${opacity(one)}: ${name(one)}`);
      for (const two of blocks.slice(index + 1)) {
        const [a, b] = [box(one), box(two)];
        const gap = Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom);
        if (gap < 0) problems.push(`наложение ${-gap}px: ${name(one)} и ${name(two)}`);
        else if (gap < 7) problems.push(`слиплись, ${gap}px: ${name(one)} и ${name(two)}`);
      }
    }
    return problems;
  });

const expectTidy = (page: Page, when: string) => expect.poll(() => layoutProblems(page), { message: when }).toEqual([]);

test.describe('сворачивание блоков', () => {
  for (const width of [1280, 390]) {
    test(`${width} px: ошибка, повтор, снова ошибка, успех`, async ({ app, page }) => {
      await page.setViewportSize({ width, height: 844 });
      let release = () => {};
      await app.open(async (route, attempt) => {
        await new Promise<void>((resolve) => (release = resolve));
        await route.fulfill(attempt < 3 ? { status: 502, json: FAILURE } : { json: EXAMPLE_ANSWER });
      });
      await expectTidy(page, 'пустая страница');
      await app.summarize(`${OWN_TEXT}\n`.repeat(30));

      for (const attempt of [1, 2]) {
        await expect(app.loading).toBeVisible();
        await expectTidy(page, `загрузка ${attempt}`);
        release();
        await expect(app.alert).toBeVisible();
        await expectTidy(page, `ошибка ${attempt}`);
        await expectSeen(app.retry);
        await expectSeen(app.date);
        await expectSeen(app.insertExample);
        await app.retry.click();
      }
      await expect.poll(() => app.sent.length).toBe(3);
      release();
      await expect(app.summaryHeading).toBeVisible();
      await expectTidy(page, 'результат');
    });
  }

  test('быстрые смены состояния и ширины не оставляют блок полуоткрытым', async ({ app, page }) => {
    await app.open((route) => route.fulfill({ status: 502, json: FAILURE }));
    await app.summarize(OWN_TEXT);
    for (let round = 1; round <= 6; round += 1) {
      await expect(app.alert).toBeVisible(); // не ждем, пока блоки доедут
      await page.setViewportSize({ width: round % 2 ? 390 : 1280, height: 844 });
      await app.input.press('Control+Enter');
      await expect.poll(() => app.sent.length).toBe(round + 1);
    }
    await expect(app.alert).toBeVisible();
    await expectTidy(page, 'после быстрых повторов');

    await app.openSection('История');
    await app.openSection('Новая встреча');
    await expect(app.input).toHaveValue(OWN_TEXT);
    await expectTidy(page, 'после возвращения');
  });

  test('сжатое поле показывает целые строки с начала текста', async ({ app, page }) => {
    await app.open((route) => route.fulfill({ status: 502, json: FAILURE }));
    await app.input.fill(Array.from({ length: 40 }, (_, line) => `Строка ${line + 1}`).join('\n'));
    await app.submit.click();
    await expect(app.alert).toBeVisible();

    const lines = () =>
      app.input.evaluate((input: HTMLTextAreaElement) => {
        const { lineHeight, paddingTop } = getComputedStyle(input);
        const top = input.getBoundingClientRect().top;
        const visibleBottom = Math.min(input.getBoundingClientRect().bottom, input.closest('.field')!.getBoundingClientRect().bottom);
        const fits = (visibleBottom - top - parseFloat(paddingTop)) / parseFloat(lineHeight);
        return { scrollTop: input.scrollTop, lines: Math.round(fits * 10) / 10 };
      });
    await expect.poll(lines).toEqual({ scrollTop: 0, lines: 2 });
    await expectTidy(page, 'ошибка с длинным текстом');
  });
});

test.describe('файл .txt', () => {
  const windows1251 = Buffer.from(
    [...FILE_TEXT].map((char) => {
      const special: Record<string, number> = { ё: 0xb8, '—': 0x97, '«': 0xab, '»': 0xbb };
      const code = char.charCodeAt(0);
      return special[char] ?? (code >= 0x410 && code <= 0x44f ? code - 0x410 + 0xc0 : code);
    }),
  );
  for (const [name, content] of [
    ['UTF-8', FILE_TEXT],
    ['UTF-8 с меткой BOM и переводами строк Windows', `\uFEFF${FILE_TEXT.replace('\n', '\r\n')}`],
    ['windows-1251', windows1251],
    ['UTF-16 LE с меткой BOM («Юникод» в старом Блокноте)', Buffer.from(`\uFEFF${FILE_TEXT}`, 'utf16le')],
    ['UTF-16 BE с меткой BOM', Buffer.from(`\uFEFF${FILE_TEXT}`, 'utf16le').swap16()],
  ] as const) {
    test(`${name}: текст в поле без искажений и отправляется`, async ({ app }) => {
      await app.open();
      await app.attach('встреча.TXT', content);
      await expect(app.input).toHaveValue(FILE_TEXT);
      await app.submit.click();
      await expect(app.summaryHeading).toBeVisible();
      expect(app.sent).toEqual([FILE_TEXT]);
    });
  }

  for (const [name, file, content, message] of [
    ['двоичный файл с расширением .txt', 'photo.txt', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]), 'Это не текстовый файл'],
    ['больше 1 МБ', 'long.txt', Buffer.alloc(1024 * 1024 + 1, 'a'), 'Файл слишком большой. Можно приложить до 1 МБ'],
    ['пустой', 'empty.txt', '', 'Файл пустой'],
    ['другое расширение', 'plan.pdf', '%PDF', 'Подойдет только текстовый файл .txt'],
  ] as const) {
    test(`${name}: понятный отказ, свой текст на месте`, async ({ app, page }) => {
      await app.open();
      await app.input.fill(OWN_TEXT);
      await app.attach(file, content);
      // О подмене спросят до чтения файла: согласие не должно стоить человеку его текста.
      if (file === 'photo.txt') await app.replaceOwnText.click();

      await expect(app.alert).toContainText(message);
      await expect(app.input).toHaveValue(OWN_TEXT);
      await expectTidy(page, 'сообщение о файле');
      await page.getByRole('button', { name: 'Понятно' }).click();
      await expect(app.alert).toBeHidden();
      expect(app.sent).toEqual([]);
    });
  }

  test('вопрос перед заменой: имя с HTML это просто текст, «Оставить» и «Заменить» работают', async ({ app, page }) => {
    const name = '<img src=x onerror="window.hacked=1"><b>план</b>.txt';
    const content = '<script>window.hacked = 1</script> Аня подготовит макет';
    await app.open();
    await app.input.fill(OWN_TEXT);

    await app.attach(name, content);
    await expect(page.getByText(`Заменить введенный текст файлом «${name}»?`)).toBeVisible();
    await expect(app.input).toHaveValue(OWN_TEXT);
    await app.keepOwnText.click();
    await expect(app.input).toHaveValue(OWN_TEXT);

    await app.attach(name, content); // тот же файл можно выбрать еще раз
    await app.replaceOwnText.click();
    await expect(app.input).toHaveValue(content);
    await expect(page.locator('main img, main b:text-is("план")')).toHaveCount(0);
    expect(await page.evaluate(() => 'hacked' in window)).toBe(false);
  });

  test('дата, выбранная пока файл читается, не сбрасывается', async ({ app, page }) => {
    await page.addInitScript(() => {
      const read = Blob.prototype.arrayBuffer;
      const released = new Promise<void>((resolve) => Object.assign(window, { releaseFile: resolve }));
      Blob.prototype.arrayBuffer = async function () {
        await released;
        return read.call(this);
      };
    });
    await app.open();
    await app.attach('встреча.txt', FILE_TEXT);
    await app.setDate('16.11.2026');
    await expect(app.input).toHaveValue(''); // файл еще читается
    await page.evaluate(() => (window as unknown as { releaseFile: () => void }).releaseFile());

    await expect(app.input).toHaveValue(FILE_TEXT);
    await expect(app.date).toContainText('16 ноября');
    await app.submit.click();
    await expect(app.summaryHeading).toBeVisible();
    expect(app.sentDates).toEqual(['2026-11-16']);
  });

  for (const target of ['main', '#attach-menu']) {
    test(`файл можно бросить: ${target}`, async ({ app, page }) => {
      await app.open();
      if (target !== 'main') {
        await app.clip.click();
        await app.expectAttachMenu(true);
      }
      const data = await page.evaluateHandle((text) => {
        const transfer = new DataTransfer();
        transfer.items.add(new File([text], 'встреча.txt', { type: 'text/plain' }));
        return transfer;
      }, FILE_TEXT);
      // Настоящий dragover идет, пока файл держат над страницей. Одиночный мог бы опередить загрузку скриптов.
      await expect(async () => {
        await page.dispatchEvent(target, 'dragover', { dataTransfer: data });
        await expect(page.locator('#attach-menu')).toHaveAttribute('data-drop', 'true', { timeout: 300 });
      }).toPass({ timeout: 10_000 });
      await page.dispatchEvent(target, 'drop', { dataTransfer: data });
      await expect(app.input).toHaveValue(FILE_TEXT);
      await app.expectAttachMenu(false);
    });
  }
});

test.describe('меню скрепки', () => {
  test('закрывается вторым нажатием, Esc, нажатием мимо и выбором файла, с календарем вместе не открыто', async ({ app, page }) => {
    await app.open();
    const openMenu = async () => {
      await app.clip.click();
      await app.expectAttachMenu(true);
    };
    await openMenu();
    await expect(app.chooseFile).toBeFocused();
    await app.clip.click();
    await app.expectAttachMenu(false);

    await openMenu();
    await page.keyboard.press('Escape');
    await app.expectAttachMenu(false);
    await expect(app.clip).toBeFocused();

    await openMenu();
    await page.mouse.click(10, 400);
    await app.expectAttachMenu(false);

    await openMenu();
    await app.date.press('Enter'); // мышью не нажать: меню лежит поверх кнопки даты
    await expectSeen(app.calendar);
    await app.expectAttachMenu(false);
    await openMenu();
    await expect(app.calendar).toBeHidden();

    const chooser = page.waitForEvent('filechooser');
    await app.chooseFile.click();
    await (await chooser).setFiles({ name: 'встреча.txt', mimeType: 'text/plain', buffer: Buffer.from(FILE_TEXT) });
    await expect(app.input).toHaveValue(FILE_TEXT);
    await app.expectAttachMenu(false);
  });

  test('прокрутка колесом закрывает, а сдвиг страницы самим браузером нет', async ({ app, page }) => {
    await app.open();
    await app.summarize(OWN_TEXT);
    await expect(app.summaryHeading).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 500 }); // страница точно длиннее окна
    await expectTidy(page, 'результат');
    await app.clip.click();
    await app.expectAttachMenu(true);

    await page.evaluate(() => window.scrollBy(0, 20));
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
    await page.waitForTimeout(300);
    await app.expectAttachMenu(true);

    await page.mouse.move(100, 250);
    await page.mouse.wheel(0, 200);
    await app.expectAttachMenu(false);
  });

  test.describe('телефон', () => {
    test.use({
      hasTouch: true,
      isMobile: async ({ browserName }, provide) => provide(browserName !== 'firefox'), // Firefox этого не умеет
      viewport: { width: 390, height: 844 },
    });

    test('меню целиком на экране, о перетаскивании ни слова', async ({ app, page, browserName }) => {
      test.skip(browserName === 'firefox', 'Playwright не изображает в Firefox телефон без курсора');
      await app.open();
      for (const [width, height] of [
        [390, 844],
        [320, 568],
      ]) {
        await page.setViewportSize({ width, height });
        await app.clip.tap();
        await app.expectAttachMenu(true);
        await app.expectAttachMenuFits();
        await expect(app.chooseFile).toBeVisible();
        await expect(app.attachMenu.getByText(/перетащ/i)).toBeHidden();
        await app.clip.tap();
        await app.expectAttachMenu(false);
      }
    });
  });
});

test('аудио не включено: о нем нигде ни слова, запись не принимают', async ({ app, page, request }) => {
  const AUDIO = /аудио|запис[ьи]|диктофон|mp3|m4a|wav|ogg|webm/i;
  const everything = () =>
    page.evaluate(() =>
      [
        document.body.innerText,
        ...[...document.querySelectorAll('body *')].flatMap((element) =>
          ['title', 'aria-label', 'accept', 'placeholder'].map((name) => element.getAttribute(name) ?? ''),
        ),
      ].join('\n'),
    );
  await app.open();
  await app.clip.click();
  await app.expectAttachMenu(true);
  expect(await everything()).toContain('.txt');
  expect(await everything()).not.toMatch(AUDIO);

  await app.attach('meeting.mp3', 'ID3');
  await expect(app.alert).toBeVisible();
  expect(await everything()).not.toMatch(AUDIO);

  const response = await request.post('/api/transcribe', { headers: { 'Content-Type': 'audio/mpeg' }, data: Buffer.from('ID3') });
  expect(response.ok()).toBe(false);
});

test.describe('календарь', () => {
  test('открывается нажатием, закрывается вторым нажатием, Esc и нажатием мимо', async ({ app, page }) => {
    await app.open();
    await app.date.click();
    await expectSeen(app.calendar);
    await app.date.click();
    await expect(app.calendar).toBeHidden();

    await app.date.click();
    await expectSeen(app.calendar);
    await page.keyboard.press('Escape');
    await expect(app.calendar).toBeHidden();
    await expect(app.date).toBeFocused();

    await app.date.click();
    await expectSeen(app.calendar);
    await page.mouse.click(10, 400);
    await expect(app.calendar).toBeHidden();
    await expect(app.date).toContainText('24 декабря');
  });

  test('целиком с клавиатуры, выбранная дата уходит на сервер', async ({ app, page }) => {
    await app.open();
    await app.input.fill(OWN_TEXT);
    await app.date.focus();
    await page.keyboard.press('Enter');
    await expect(app.calendar.getByRole('button', { name: '24 декабря' })).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await expect(app.calendar.getByRole('button', { name: '16 декабря' })).toBeFocused();
    await page.keyboard.press('PageUp');
    await expect(app.calendar.getByText('Ноябрь 2026')).toBeVisible();
    await expect(app.calendar.getByRole('button', { name: '16 ноября' })).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(app.calendar).toBeHidden();
    await expect(app.date).toContainText('16 ноября');
    await expect(app.date).toBeFocused();
    await app.input.press('Control+Enter');
    await expect(app.summaryHeading).toBeVisible();
    expect(app.sentDates).toEqual(['2026-11-16']);
  });

  test('даты вне 2000-2099 и несуществующие не принимаются, текст встречи на месте', async ({ app }) => {
    await app.open();
    await app.input.fill(OWN_TEXT);
    await app.date.click();
    for (const wrong of ['31.12.1999', '01.01.2100', '31.02.2026', 'завтра']) {
      await app.dateInput.fill(wrong);
      await app.dateInput.press('Enter');
      await expect(app.dateInput).toHaveAttribute('aria-invalid', 'true');
      await expect(app.calendar).toBeVisible();
      await expect(app.date).toContainText('24 декабря');
    }

    await app.dateInput.fill('01.01.2000');
    await expect(app.calendar.getByRole('button', { name: 'Предыдущий месяц' })).toBeDisabled();
    await expect(app.calendar.getByRole('button', { name: '31 декабря 1999' })).toBeDisabled();
    await app.dateInput.press('Enter');
    await expect(app.date).toContainText('1 января 2000');
    await expect(app.input).toHaveValue(OWN_TEXT);
  });

  for (const [width, height] of [
    [1280, 720],
    [1366, 657],
    [390, 844],
    [390, 664],
  ]) {
    test(`${width}x${height}: календарь по центру под полем, последнюю неделю видно или можно докрутить`, async ({ app, page }) => {
      await page.setViewportSize({ width, height });
      await app.open();
      await app.date.click();
      await expectSeen(app.calendar);
      const place = () =>
        app.calendar.evaluate((panel) => {
          const { left, right, top } = panel.getBoundingClientRect();
          return {
            isInside: left >= 0 && right <= innerWidth && top >= 0,
            offCenter: Math.round(Math.abs((left + right) / 2 - document.documentElement.clientWidth / 2)),
          };
        });
      await expect.poll(place).toEqual({ isInside: true, offCenter: 0 });

      await app.calendar.getByRole('grid').hover();
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(800); // открытие и прокрутка плавные, судим по тому, где все остановилось
      await expect(app.calendar.getByRole('row').last()).toBeInViewport({ ratio: 0.99 });
    });
  }
});

test.describe('тема', () => {
  const themes = (page: Page) => page.getByRole('group', { name: 'Тема оформления' });
  const themeButton = (page: Page) => page.getByRole('button', { name: 'Тема оформления' });

  test('сохраняется после перезагрузки и стоит до загрузки скриптов приложения', async ({ app, page }) => {
    await app.open();
    const background = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ink'));
    const before = await background();
    await themeButton(page).click();
    await themes(page).getByRole('button', { name: 'Кость и графит' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'b');
    expect(await background()).not.toBe(before);

    await page.unrouteAll();
    await app.openBeforeHydration(); // скрипты приложения так и не пришли
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'b');
  });

  const expectOpen = (page: Page, isOpen: boolean) => expect(themeButton(page)).toHaveAttribute('aria-expanded', String(isOpen));
  const swatch = (page: Page, name: string) => themes(page).getByRole('button', { name });
  const center = async (element: Locator) => {
    const { x, y, width, height } = (await element.boundingBox())!;
    return [x + width / 2, y + height / 2] as const;
  };

  test('мышь: после выбора список открыт, закрывается за полосой и на соседнем пункте', async ({ app, page }) => {
    await app.open();
    const neighbour = page.getByRole('navigation', { name: 'Разделы' }).getByRole('link').last(); // «Аккаунт», а без базы «Задачи»
    for (const [name, id] of [
      ['Кость и графит', 'b'],
      ['Пасмурный залив', 'c'],
    ]) {
      await themeButton(page).hover();
      await expectOpen(page, true);
      await expectSeen(swatch(page, name));
      await swatch(page, name).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', id);
      await page.waitForTimeout(1200); // смена темы идет 900 мс, список не закрывается ни во время нее, ни после
      await expectOpen(page, true);
      await expectSeen(swatch(page, name));

      if (id === 'b') await page.mouse.move(640, 300, { steps: 10 });
      else await page.mouse.move(...(await center(neighbour)), { steps: 10 });
      await expectOpen(page, false);
      await expect(themes(page).locator('button').first()).not.toBeInViewport();
    }
  });

  test('клавиатура: Esc возвращает фокус на кнопку, уход фокуса закрывает список', async ({ app, page }) => {
    await app.open();
    await themeButton(page).focus();
    await page.keyboard.press('Enter');
    await expectOpen(page, true);
    await swatch(page, 'Кость и графит').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'b');
    await expectOpen(page, true);
    await page.keyboard.press('Escape');
    await expectOpen(page, false);
    await expect(themeButton(page)).toBeFocused();

    await page.keyboard.press('Enter');
    await expectOpen(page, true);
    await app.input.focus();
    await expectOpen(page, false);
  });

  for (const [name, leaveTo] of [
    ['вверх', [0, -300]],
    ['влево', [-300, 0]],
  ] as const) {
    test(`курсор ушел ${name}: пока полоса сжимается, образцы не видны за ее краем`, async ({ app, page }) => {
      await app.open();
      await themeButton(page).hover();
      await expectSeen(swatch(page, 'Пасмурный залив'));
      await page.waitForTimeout(800); // раскрылся до конца

      const frames = page.evaluate(
        () =>
          new Promise<{ widths: number[]; outside: number[] }>((resolve) => {
            const bar = document.querySelector('.menu-glass')!;
            const list = document.querySelector('.menu-themes')!;
            const widths: number[] = [];
            const outside: number[] = [];
            const start = performance.now();
            const check = () => {
              const edge = bar.getBoundingClientRect().right;
              widths.push(Math.round(bar.getBoundingClientRect().width));
              if (Number(getComputedStyle(list).opacity) > 0.02) {
                for (const item of list.querySelectorAll('button i')) {
                  const { left, right } = item.getBoundingClientRect();
                  const clip = item.closest('.menu-fan')!.getBoundingClientRect(); // обрезает образцы
                  const [from, to] = [Math.max(left, clip.left), Math.min(right, clip.right)];
                  if (to > from && to > edge + 1) outside.push(Math.round(to - edge));
                }
              }
              if (performance.now() - start < 1500) requestAnimationFrame(check);
              else resolve({ widths, outside });
            };
            check();
          }),
      );
      const [x, y] = await center(themeButton(page));
      await page.mouse.move(x + leaveTo[0], y + leaveTo[1], { steps: 5 });
      const { widths, outside } = await frames;
      expect(widths.at(-1), 'полоса должна сжаться').toBeLessThan(widths[0] - 50);
      expect(outside, 'на сколько px образцы вышли за край').toEqual([]);
    });
  }

  test.describe('касание', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

    test('после выбора список открыт, закрывается вторым нажатием на кнопку и нажатием мимо', async ({ app, page }) => {
      await app.open();
      await themeButton(page).tap();
      await expectSeen(swatch(page, 'Кость и графит'));
      await swatch(page, 'Кость и графит').tap();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'b');
      await page.waitForTimeout(1200);
      await expectOpen(page, true);
      await themeButton(page).tap();
      await expectOpen(page, false);

      await themeButton(page).tap();
      await expectOpen(page, true);
      await page.touchscreen.tap(60, 130);
      await expectOpen(page, false);
    });

    test('касание любого раздела закрывает список, даже если раздел уже открыт', async ({ app, page }) => {
      await app.open();
      const sections = page.getByRole('navigation', { name: 'Разделы' }).getByRole('link');
      await expect(sections.first()).toHaveAttribute('aria-current', 'page'); // начинаем с открытого
      for (const section of await sections.all()) {
        await themeButton(page).tap();
        await expectOpen(page, true);
        await section.tap();
        await expectOpen(page, false);
        await expect(page.locator('.menu-themes')).toHaveAttribute('inert');
        await expect(page).toHaveURL((await section.getAttribute('href'))!);
      }
    });

    // Настоящего Safari на iPhone здесь нет: приложение узнает его по CSS.supports, это и подменяем.
    test('iPhone: четыре быстрых нажатия оставляют последнюю тему и одну стену', async ({ app, page }) => {
      await page.addInitScript(() => {
        const supports = CSS.supports.bind(CSS) as (...args: string[]) => boolean;
        CSS.supports = (...args: string[]) => args[0] === '-webkit-touch-callout' || supports(...args);
        const seen = { circles: 0, walls: 0 };
        document.startViewTransition = () => {
          seen.circles++;
          throw new Error('на iPhone круга быть не должно');
        };
        new MutationObserver(() => {
          seen.walls = Math.max(seen.walls, document.querySelectorAll('.wall').length);
        }).observe(document, { childList: true, subtree: true });
        Object.assign(window, { seen });
      });
      await app.open();
      const ink = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ink'));
      const before = await ink();
      await themeButton(page).tap();
      await expectSeen(swatch(page, 'Кость и графит'));
      await page.waitForTimeout(800); // список раскрылся до конца
      const [glass, bone, bay] = await Promise.all(
        ['Бутылочное стекло', 'Кость и графит', 'Пасмурный залив'].map((name) => center(swatch(page, name))),
      );
      for (const [x, y] of [bone, bay, glass, bone]) await page.touchscreen.tap(x, y);

      await expect(page.locator('html')).toHaveAttribute('data-theme', 'b');
      await expect(page.locator('.wall')).toHaveCount(1);
      await expect(page.locator('html')).not.toHaveClass(/recolor/);
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'b');
      expect(await ink()).not.toBe(before);
      expect(await page.locator('.wall').evaluate((wall) => getComputedStyle(wall).opacity)).toBe('1');
      await expectOpen(page, true);
      const seen = await page.evaluate(() => (window as unknown as { seen: { circles: number; walls: number } }).seen);
      expect(seen.circles).toBe(0);
      expect(seen.walls, 'прежняя стена должна была лежать под новой').toBeGreaterThan(1);
    });
  });

  test('390 px: список тем не выходит за край, все темы можно нажать', async ({ app, page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await app.open();
    for (const [name, id] of [
      ['Кость и графит', 'b'],
      ['Пасмурный залив', 'c'],
      ['Бутылочное стекло', 'a'],
    ]) {
      await themeButton(page).click();
      const option = themes(page).getByRole('button', { name });
      await expectSeen(option);
      const outside = () =>
        themes(page).getByRole('button').evaluateAll((buttons) =>
          buttons.map((button) => button.getBoundingClientRect()).filter(({ left, right }) => left < 0 || right > innerWidth).length,
        );
      await expect.poll(outside).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      await option.click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', id);
    }
  });
});
