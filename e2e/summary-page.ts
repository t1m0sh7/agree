import type { Locator, Page, Route } from '@playwright/test';

export const EXAMPLE_ANSWER = {
  summary: 'Команда договорилась выпустить первую версию в пятницу.',
  tasks: [
    { title: 'Подготовить макет', assignee: 'Аня', deadline: null },
    { title: 'Проверить форму', assignee: 'Борис', deadline: null },
  ],
};

export const apiError = (code: string, message: string) => ({ error: { code, message } });

type Handler = (route: Route, attempt: number) => Promise<void>;

/** Страница приложения глазами пользователя. Сервер подменен, до модели запросы не доходят. */
export class SummaryPage {
  /** Тексты, которые клиент отправил на сервер. */
  readonly sent: string[] = [];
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
  readonly outdated: Locator;

  constructor(readonly page: Page) {
    this.input = page.getByLabel('Текст встречи');
    this.submit = page.getByRole('button', { name: 'Сделать резюме' });
    // У Next.js есть свой пустой role="alert" для объявления переходов, его пропускаем.
    this.alert = page.getByRole('alert').filter({ hasText: /\S/ });
    this.loading = page.getByRole('status').filter({ hasText: /^\s*Обрабатываем/ });
    this.retry = page.getByRole('button', { name: 'Повторить' });
    this.summaryHeading = page.getByRole('heading', { name: 'Резюме встречи' });
    this.tasksHeading = page.getByRole('heading', { name: 'Задачи', exact: true });
    this.insertExample = page.getByRole('button', { name: 'Вставить пример' });
    this.keepOwnText = page.getByRole('button', { name: 'Оставить мой текст' });
    this.replaceOwnText = page.getByRole('button', { name: 'Заменить', exact: true });
    this.outdated = page.getByText('Текст в поле изменился');
  }

  task(title: string): Locator {
    return this.page.getByRole('listitem').filter({ hasText: title });
  }

  async open(handler: Handler = (route) => route.fulfill({ json: EXAMPLE_ANSWER })) {
    await this.page.route('**/api/summarize', async (route) => {
      this.sent.push(route.request().postDataJSON().transcript);
      await handler(route, this.sent.length);
    });
    await this.page.goto('/');
  }

  async summarize(text: string) {
    await this.input.fill(text);
    await this.submit.click();
  }
}
