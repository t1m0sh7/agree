import { expect, type Locator, type Page, type Route } from '@playwright/test';
import type { Task } from '../lib/schema';

export const EXAMPLE_ANSWER = {
  title: 'Обсуждение планов',
  summary: 'Команда договорилась выпустить первую версию в пятницу.',
  speakers: [],
  tasks: [
    { title: 'Подготовить макет', assignee: 'Аня', deadline: null, assignedBy: null, approach: null, dueDate: null, quote: null },
    { title: 'Проверить форму', assignee: 'Борис', deadline: null, assignedBy: null, approach: null, dueDate: null, quote: null },
  ],
};

/** Ответ сервера с задачами. Чего в задаче не указали, того на встрече не назвали. */
export function answer(tasks: (Partial<Task> & { title: string })[], rest: { title?: string; summary?: string } = {}) {
  const empty = { assignee: null, deadline: null, assignedBy: null, approach: null, dueDate: null, quote: null };
  return { ...EXAMPLE_ANSWER, ...rest, tasks: tasks.map((task) => ({ ...empty, ...task })) };
}

export const apiError = (code: string, message: string) => ({ error: { code, message } });

/** toBeVisible не смотрит на opacity. Здесь элемент и все его родители должны быть непрозрачны. */
export async function expectSeen(element: Locator) {
  await expect(element).toBeVisible();
  const opacity = () =>
    element.evaluate((node) => {
      let result = 1;
      for (let item: Element | null = node; item; item = item.parentElement) {
        result *= Number(getComputedStyle(item).opacity);
      }
      return result;
    });
  await expect.poll(opacity, { message: 'элемент прозрачный' }).toBeGreaterThan(0.95);
}

type Handler = (route: Route, attempt: number) => Promise<void>;

/** Страница приложения глазами пользователя. Сервер подменен, до модели запросы не доходят. */
export class SummaryPage {
  /** Тексты, которые клиент отправил на сервер. */
  readonly sent: string[] = [];
  /** Дата встречи из каждого запроса. */
  readonly sentDates: (string | undefined)[] = [];
  readonly input: Locator;
  readonly submit: Locator;
  readonly alert: Locator;
  readonly loading: Locator;
  readonly retry: Locator;
  readonly summaryHeading: Locator;
  readonly tasksHeading: Locator;
  readonly insertExample: Locator;
  readonly keepOwnText: Locator;
  readonly replaceOwnText: Locator;
  readonly counter: Locator;
  readonly file: Locator;
  readonly clip: Locator;
  /** Меню, которое открывает скрепка. */
  readonly attachMenu: Locator;
  readonly chooseFile: Locator;
  readonly date: Locator;
  readonly calendar: Locator;
  /** Поле внутри календаря. */
  readonly dateInput: Locator;
  /** «До какого числа» в форме задачи. */
  readonly taskDate: Locator;
  readonly copy: Locator;
  readonly copied: Locator;
  /** Элемент с фокусом. Если фокус потерян (на body), не находит ничего. */
  readonly focused: Locator;

  constructor(readonly page: Page) {
    this.input = page.getByLabel('Текст встречи');
    this.submit = page.getByRole('button', { name: 'Сделать резюме' });
    // У Next.js есть свой пустой role="alert" для объявления переходов, его пропускаем.
    this.alert = page.getByRole('alert').filter({ hasText: /\S/ });
    this.loading = page.getByRole('status').filter({ hasText: /^\s*Обрабатываем/ });
    this.retry = page.getByRole('button', { name: 'Повторить' });
    this.summaryHeading = page.getByRole('heading', { name: 'Резюме встречи' });
    this.tasksHeading = page.getByRole('heading', { name: 'Задачи', exact: true });
    this.insertExample = page.getByRole('button', { name: 'Попробовать на примере' });
    this.keepOwnText = page.getByRole('button', { name: 'Оставить мой текст' });
    this.replaceOwnText = page.getByRole('button', { name: 'Заменить', exact: true });
    this.counter = page.getByText(/^\s*[\d\s]+ \/ 100\s000/);
    this.copy = page.getByRole('button', { name: 'Скопировать резюме' });
    this.copied = page.getByRole('button', { name: 'Скопировано' });
    this.file = page.locator('input[type="file"]');
    this.clip = page.getByRole('button', { name: 'Приложить файл' });
    this.attachMenu = page.getByRole('dialog', { name: 'Приложить файл' });
    this.chooseFile = this.attachMenu.getByRole('button', { name: 'Выбрать файл' });
    this.date = page.getByRole('button', { name: /^Дата встречи/ });
    this.calendar = page.getByRole('dialog', { name: /^Выбор даты|^До какого числа/ });
    // Календарей на странице бывает два: у встречи и в форме задачи. Открыт всегда один.
    this.dateInput = page.getByLabel('Дата: день, месяц, год').filter({ visible: true });
    this.taskDate = page.getByRole('button', { name: /^До какого числа/ });
    this.focused = page.locator(':focus');
  }

  task(title: string): Locator {
    return this.page.getByRole('listitem').filter({ hasText: title });
  }

  /** Все, что карточка сообщает о задаче, без подписей кнопок, украшений и закрытой формы. */
  facts(title: string): Promise<string> {
    return this.task(title).evaluate((card) => {
      const copy = card.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('button, [aria-hidden="true"], [inert]').forEach((element) => element.remove());
      return copy.textContent.trim();
    });
  }

  async open(
    handler: Handler = (route) => route.fulfill({ json: EXAMPLE_ANSWER }),
    waitUntil: 'load' | 'domcontentloaded' = 'load',
  ) {
    await this.page.route('**/api/summarize', async (route) => {
      const { transcript, meetingDate } = route.request().postDataJSON();
      this.sent.push(transcript);
      this.sentDates.push(meetingDate);
      await handler(route, this.sent.length);
    });
    await this.page.goto('/', { waitUntil });
  }

  /** Страница видна, но скрипты приложения еще не пришли. /theme.js не держим: без него страница не рисуется. */
  async openBeforeHydration(): Promise<() => void> {
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await this.page.route(/\/_next\/.*\.js(\?|$)/, async (route) => {
      await released;
      await route.continue();
    });
    await this.open(undefined, 'domcontentloaded');
    return release;
  }

  /** Дата в виде ДД.ММ.ГГГГ. Пустая строка стирает дату. */
  async setDate(text: string, button = this.date) {
    await button.click();
    await this.dateInput.fill(text);
    await this.dateInput.press('Enter');
    await expect(this.calendar).toBeHidden();
  }

  async attach(name: string, content: string | Buffer) {
    await this.file.setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(content) });
  }

  async expectAttachMenu(isOpen: boolean) {
    await expect(this.clip).toHaveAttribute('aria-expanded', String(isOpen));
    if (isOpen) await expectSeen(this.attachMenu);
    else await expect(this.attachMenu).toBeHidden();
  }

  /** Меню целиком в окне, нижнюю полосу не закрывает, и ничего в нем не обрезано. */
  async expectAttachMenuFits() {
    const problems = () =>
      this.attachMenu.evaluate((menu) => {
        const { left, right, top, bottom } = menu.getBoundingClientRect();
        const bar = document.querySelector('.menu-glass')!.getBoundingClientRect();
        const found: string[] = [];
        if (left < 0 || right > innerWidth) found.push(`за боковым краем: ${left}..${right} из ${innerWidth}`);
        if (top < 0 || bottom > bar.top) found.push(`по высоте: ${top}..${bottom}, полоса с ${bar.top}`);
        if (menu.scrollWidth > menu.clientWidth) found.push(`обрезано по ширине: ${menu.scrollWidth} из ${menu.clientWidth}`);
        if (menu.scrollHeight > menu.clientHeight) found.push(`обрезано по высоте: ${menu.scrollHeight} из ${menu.clientHeight}`);
        if (document.documentElement.scrollWidth > innerWidth) found.push('у страницы горизонтальная прокрутка');
        return found;
      });
    await expect.poll(problems).toEqual([]);
  }

  async openSection(section: 'Новая встреча' | 'История' | 'Задачи') {
    const address = { 'Новая встреча': '/', История: '/history', Задачи: '/tasks' }[section];
    await this.page.getByRole('navigation', { name: 'Разделы' }).getByRole('link', { name: section }).click();
    // Переход идет без перезагрузки страницы, поэтому ждем, пока новый раздел откроется.
    await expect(this.page).toHaveURL(address);
    if (address !== '/') await expect(this.page.getByRole('heading', { name: section, level: 1 })).toBeVisible();
  }

  async summarize(text: string) {
    await this.input.fill(text);
    await this.submit.click();
  }
}
