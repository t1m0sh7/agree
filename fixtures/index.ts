import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Чего ждем от одной задачи. `null` значит: на встрече этого не назвали, и в ответе должно быть `null`. */
export type ExpectedTask = {
  title: RegExp;
  assignee: RegExp | null;
  deadline: RegExp | null;
};

export type MeetingFixture = {
  name: string;
  transcript: string;
  summary: { mentions?: RegExp; language: 'ru' | 'en' };
  /** Полный список задач: лишняя задача в ответе тоже ошибка. */
  tasks: ExpectedTask[];
};

function read(file: string): string {
  return readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8').trim();
}

export const fixtures: MeetingFixture[] = [
  {
    name: 'пример из задания: пятница относится к выпуску, а не к задачам',
    transcript: read('./01-example.txt'),
    summary: { mentions: /пятниц/i, language: 'ru' },
    tasks: [
      { title: /макет/i, assignee: /^Аня$/, deadline: null },
      { title: /(^|\s)форм/i, assignee: /^Борис$/, deadline: null },
    ],
  },
  {
    name: 'встреча без задач',
    transcript: read('./02-no-tasks.txt'),
    summary: { mentions: /конференц/i, language: 'ru' },
    tasks: [],
  },
  {
    name: 'у каждой задачи назван ответственный и срок',
    transcript: read('./03-explicit.txt'),
    summary: { language: 'ru' },
    tasks: [
      { title: /смет/i, assignee: /^Марина$/, deadline: /сред/i },
      { title: /аналитик/i, assignee: /^Олег$/, deadline: /15 января/i },
      { title: /подрядчик/i, assignee: /^Света$/, deadline: /завтра.*обед/i },
    ],
  },
  {
    name: 'ловушка: даты релиза и демо рядом с задачами',
    transcript: read('./04-event-date-trap.txt'),
    summary: { mentions: /20 января/i, language: 'ru' },
    tasks: [
      { title: /презентаци/i, assignee: /^Катя$/, deadline: null },
      { title: /вход/i, assignee: /^Денис$/, deadline: /вторник/i },
      { title: /(^|\s)прав/i, assignee: /^Тимур$/, deadline: null },
    ],
  },
  {
    name: 'ловушка: у задачи есть срок, но нет ответственного',
    transcript: read('./05-no-assignee.txt'),
    summary: { language: 'ru' },
    tasks: [
      { title: /(^|\s)цен/i, assignee: null, deadline: /кон(ца|ец|цу) месяца/i },
      { title: /письм/i, assignee: /^Илья$/, deadline: null },
    ],
  },
  {
    // Отвергнутая идея (темная тема) и уже сделанное (доступы) задачами не считаются.
    name: 'длинная живая расшифровка с репликами',
    transcript: read('./06-long-dialogue.txt'),
    summary: { mentions: /кабинет/i, language: 'ru' },
    tasks: [
      { title: /оплат|кнопк/i, assignee: /^Рустам$/, deadline: /понедельник/i },
      { title: /текст/i, assignee: /^Вера$/, deadline: null },
      { title: /диск|Глеб/i, assignee: /^Ольга$/, deadline: /сегодня/i },
      { title: /анкет|отзыв/i, assignee: null, deadline: /показ/i },
    ],
  },
  {
    // Почти предел длины: заодно измеряет, укладывается ли модель в 45 секунд.
    // Выгрузку по возвратам по ходу встречи передали от Артема Кириллу и сменили срок.
    name: 'встреча почти на 30 000 символов',
    transcript: read('./08-near-limit.txt'),
    summary: { language: 'ru' },
    tasks: [
      { title: /двоен|двойн/i, assignee: /^Артем$/, deadline: /четверг/i },
      { title: /корзин/i, assignee: /^Юля$/, deadline: null },
      { title: /вывеск/i, assignee: /^Юля$/, deadline: null },
      { title: /остатк/i, assignee: /^Семен$/, deadline: /десятого февраля|10 февраля/i },
      { title: /ответ/i, assignee: /^Кирилл$/, deadline: /пятниц/i },
      { title: /возврат/i, assignee: /^Кирилл$/, deadline: /понедельник/i },
      { title: /бюджет/i, assignee: /^Наталья$/, deadline: null },
      { title: /фотограф/i, assignee: null, deadline: /кон(ца|ец|цу) месяца/i },
    ],
  },
  {
    name: 'английский текст: ответ на английском',
    transcript: read('./07-english.txt'),
    summary: { mentions: /newsletter/i, language: 'en' },
    tasks: [
      { title: /intro/i, assignee: /^Tom$/, deadline: null },
      { title: /link/i, assignee: /^Priya$/, deadline: /friday/i },
    ],
  },
];
