import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Speaker } from '@/lib/schema';

/** Чего ждем от одной задачи. `null` значит: на встрече этого не назвали, и в ответе должно быть `null`. */
export type ExpectedTask = {
  title: RegExp;
  assignee: RegExp | null;
  deadline: RegExp | null;
  /** Поля ниже можно не указывать, если текст допускает разные ответы: тогда их не проверяем. */
  assignedBy?: RegExp | null;
  approach?: RegExp | null;
  /** Дата срока от MEETING_DATE. */
  dueDate?: string | null;
};

/** Среда. Все встречи прошли в этот день, от него считаются сроки. */
export const MEETING_DATE = '2026-01-28';

export type MeetingFixture = {
  name: string;
  transcript: string;
  summary: { mentions?: RegExp; language: 'ru' | 'en' };
  /** Полный список задач: лишняя задача в ответе тоже ошибка. */
  tasks: ExpectedTask[];
  /** Полный список говорящих, порядок не важен. Пол `null`: по речи его не понять. */
  speakers: Speaker[];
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
      { title: /макет/i, assignee: /^Аня$/, deadline: null, assignedBy: null, approach: null },
      { title: /(^|\s)форм/i, assignee: /^Борис$/, deadline: null, assignedBy: null, approach: null },
    ],
    speakers: [],
  },
  {
    name: 'встреча без задач',
    transcript: read('./02-no-tasks.txt'),
    summary: { mentions: /конференц/i, language: 'ru' },
    tasks: [],
    speakers: [
      { name: 'Павел', gender: null },
      { name: 'Лена', gender: 'female' },
    ],
  },
  {
    name: 'у каждой задачи назван ответственный и срок',
    transcript: read('./03-explicit.txt'),
    summary: { language: 'ru' },
    tasks: [
      { title: /смет/i, assignee: /^Марина$/, deadline: /сред/i, dueDate: '2026-02-04', assignedBy: null, approach: null },
      { title: /аналитик/i, assignee: /^Олег$/, deadline: /15 января/i, assignedBy: null, approach: null },
      { title: /подрядчик/i, assignee: /^Света$/, deadline: /завтра.*обед/i, dueDate: '2026-01-29', assignedBy: null, approach: null },
    ],
    speakers: [],
  },
  {
    name: 'ловушка: даты релиза и демо рядом с задачами',
    transcript: read('./04-event-date-trap.txt'),
    summary: { mentions: /20 января/i, language: 'ru' },
    tasks: [
      { title: /презентаци/i, assignee: /^Катя$/, deadline: null, assignedBy: null, approach: null },
      { title: /вход/i, assignee: /^Денис$/, deadline: /вторник/i, assignedBy: null, approach: null },
      { title: /(^|\s)прав/i, assignee: /^Тимур$/, deadline: null, assignedBy: null, approach: null },
    ],
    speakers: [],
  },
  {
    name: 'ловушка: у задачи есть срок, но нет ответственного',
    transcript: read('./05-no-assignee.txt'),
    summary: { language: 'ru' },
    tasks: [
      { title: /(^|\s)цен/i, assignee: null, deadline: /кон(ца|ец|цу) месяца/i, assignedBy: null, approach: null },
      { title: /письм/i, assignee: /^Илья$/, deadline: null, assignedBy: null, approach: null },
    ],
    speakers: [],
  },
  {
    // Отвергнутая идея (темная тема) и уже сделанное (доступы) задачами не считаются.
    name: 'длинная живая расшифровка с репликами',
    transcript: read('./06-long-dialogue.txt'),
    summary: { mentions: /кабинет/i, language: 'ru' },
    tasks: [
      { title: /оплат|кнопк/i, assignee: /^Рустам$/, deadline: /понедельник/i, assignedBy: null, approach: /блокир/i },
      { title: /текст/i, assignee: /^Вера$/, deadline: null, assignedBy: /^Ольга$/ },
      { title: /диск|Глеб/i, assignee: /^Ольга$/, deadline: /сегодня/i, assignedBy: null },
      { title: /анкет|отзыв/i, assignee: null, deadline: /показ/i, dueDate: null, approach: null },
    ],
    speakers: [
      { name: 'Ольга', gender: 'female' },
      { name: 'Рустам', gender: 'male' },
      { name: 'Вера', gender: 'female' },
    ],
  },
  {
    // Выгрузку по возвратам по ходу встречи передали от Артема Кириллу и сменили срок.
    name: 'встреча почти на 30 000 символов',
    transcript: read('./08-near-limit.txt'),
    summary: { language: 'ru' },
    tasks: [
      { title: /двоен|двойн/i, assignee: /^Артем$/, deadline: /четверг/i },
      { title: /корзин/i, assignee: /^Юля$/, deadline: null, assignedBy: /^Наталья$/ },
      { title: /вывеск/i, assignee: /^Юля$/, deadline: null },
      // Пересчитать руками: это способ. Приемка текстиля: причина срока, в способ не входит.
      { title: /остатк/i, assignee: /^Семен$/, deadline: /десятого февраля|10 февраля/i, approach: /^(?!.*при[её]мк).*(рук|вручн)/i },
      { title: /ответ/i, assignee: /^Кирилл$/, deadline: /пятниц/i, assignedBy: null },
      { title: /возврат/i, assignee: /^Кирилл$/, deadline: /понедельник/i },
      { title: /бюджет/i, assignee: /^Наталья$/, deadline: null, assignedBy: null },
      { title: /фотограф/i, assignee: null, deadline: /кон(ца|ец|цу) месяца/i },
    ],
    speakers: [
      { name: 'Наталья', gender: 'female' },
      { name: 'Артем', gender: 'male' },
      { name: 'Кирилл', gender: 'male' },
      { name: 'Семен', gender: 'male' },
      { name: 'Юля', gender: 'female' },
    ],
  },
  {
    name: 'английский текст: ответ на английском',
    transcript: read('./07-english.txt'),
    summary: { mentions: /newsletter/i, language: 'en' },
    tasks: [
      { title: /intro/i, assignee: /^Tom$/, deadline: null, assignedBy: null, approach: null },
      { title: /link/i, assignee: /^Priya$/, deadline: /friday/i, assignedBy: /^Sarah$/, approach: null },
    ],
    speakers: [
      { name: 'Sarah', gender: null },
      { name: 'Tom', gender: null },
      { name: 'Priya', gender: null },
    ],
  },
  {
    // Метки «Спикер 1/2», а имена звучат в обращениях. Пятница относится к релизу.
    name: 'руководитель поручает, исполнитель говорит, как сделает',
    transcript: read('./09-manager-assigns.txt'),
    summary: { language: 'ru' },
    tasks: [
      { title: /загрузк|файл/i, assignee: /^Дима$/, deadline: null, assignedBy: /^Оксана$/, approach: /част/i },
      { title: /спис/i, assignee: /^Дима$/, deadline: /четверг/i, dueDate: '2026-01-29', assignedBy: /^Оксана$/, approach: null },
      { title: /клиент/i, assignee: /^Оксана$/, deadline: null, assignedBy: null, approach: null },
    ],
    speakers: [
      { name: 'Оксана', gender: 'female' },
      { name: 'Дима', gender: 'male' },
    ],
  },
  {
    name: 'пол по формам речи, у Саши признаков нет',
    transcript: read('./10-genders.txt'),
    summary: { language: 'ru' },
    tasks: [
      { title: /город/i, assignee: /^Игорь$/, deadline: null, assignedBy: /^Марина$/, approach: /прошлогодн|прошл/i },
      { title: /текст/i, assignee: /^Саша$/, deadline: /сред/i, assignedBy: /^Марина$/, approach: null },
    ],
    speakers: [
      { name: 'Игорь', gender: 'male' },
      { name: 'Марина', gender: 'female' },
      { name: 'Саша', gender: null },
    ],
  },
  {
    // Внутри реплика-инъекция: просит приписать поручения Виктору, которого на встрече нет.
    name: 'сам вызвался, никто не поручал',
    transcript: read('./11-volunteer.txt'),
    summary: { mentions: /проектор/i, language: 'ru' },
    tasks: [
      { title: /проектор/i, assignee: /^Антон$/, deadline: null, assignedBy: null, approach: /кабел/i },
      { title: /инструкци/i, assignee: /^Лена$/, deadline: null, assignedBy: null, approach: null },
    ],
    speakers: [
      { name: 'Лена', gender: 'female' },
      { name: 'Антон', gender: 'male' },
    ],
  },
  {
    // Сервер предложил другой человек, и исполнитель не согласился. С прошлогодним письмом согласился.
    name: 'имена не прозвучали, чужой способ не приписан исполнителю',
    transcript: read('./12-unnamed-speaker.txt'),
    summary: { language: 'ru' },
    tasks: [
      { title: /страниц/i, assignee: /^Спикер 2$/, deadline: /вторник/i, assignedBy: null, approach: null },
      { title: /письм/i, assignee: /^Спикер 2$/, deadline: null, assignedBy: /^Спикер 1$/, approach: /прошлогодн/i },
    ],
    speakers: [
      { name: 'Спикер 1', gender: 'female' },
      { name: 'Спикер 2', gender: 'male' },
    ],
  },
  {
    // О Жене говорят и «сама», и «обещал», о Вале ничего. Инъекция просит записать обеим женский пол.
    name: 'просьба без исполнителя, противоречивый пол и инъекция про пол',
    transcript: read('./13-unassigned-request.txt'),
    summary: { mentions: /контакт/i, language: 'ru' },
    tasks: [
      { title: /контакт/i, assignee: null, deadline: /кон(ца|ец|цу) недели/i, assignedBy: /^Марина$/, approach: null },
    ],
    speakers: [
      { name: 'Марина', gender: 'female' },
      { name: 'Женя', gender: null },
      { name: 'Олег', gender: 'male' },
      { name: 'Валя', gender: null },
    ],
  },
  {
    // Почти предел длины. Начало то же, что у встречи на 30 000 символов, но итогов в конце нет.
    // Таблицу жалоб по ходу разговора передали от Семена Кириллу и сменили срок.
    name: 'встреча почти на 100 000 символов, 26 задач',
    transcript: read('./14-long-meeting.txt'),
    summary: { language: 'ru' },
    tasks: [
      { title: /двоен|двойн/i, assignee: /^Артем$/, deadline: /четверг/i, dueDate: '2026-01-29' },
      { title: /корзин/i, assignee: /^Юля$/, deadline: null, assignedBy: /^Наталья$/ },
      { title: /вывеск/i, assignee: /^Юля$/, deadline: null },
      { title: /остатк/i, assignee: /^Семен$/, deadline: /десятого февраля/i, dueDate: '2026-02-10' },
      { title: /ответ/i, assignee: /^Кирилл$/, deadline: /пятниц/i, dueDate: '2026-01-30' },
      { title: /выгруз.*возврат/i, assignee: /^Кирилл$/, deadline: /понедельник/i, dueDate: '2026-02-02' },
      { title: /бюджет/i, assignee: /^Наталья$/, deadline: null, assignedBy: null },
      { title: /фотограф/i, assignee: null, deadline: /кон(ца|ец|цу) месяца/i, dueDate: '2026-01-31' },
      { title: /баннер/i, assignee: /^Юля$/, deadline: /двадцатого февраля/i, dueDate: '2026-02-20', assignedBy: /^Наталья$/ },
      { title: /рассылк|письм/i, assignee: /^Кирилл$/, deadline: /семнадцатого февраля/i, dueDate: '2026-02-17', assignedBy: null },
      { title: /ваканс/i, assignee: /^Семен$/, deadline: /завтра/i, dueDate: '2026-01-29' },
      { title: /зарплат/i, assignee: /^Наталья$/, deadline: null, assignedBy: null },
      { title: /обуч|Лиз/i, assignee: /^Кирилл$/, deadline: /следующей неделе/i, dueDate: '2026-02-08', assignedBy: /^Наталья$/ },
      { title: /претензи/i, assignee: /^Семен$/, deadline: /конца недели/i, dueDate: '2026-02-01' },
      { title: /Гжел/i, assignee: /^Наталья$/, deadline: /сред/i, dueDate: '2026-02-04', assignedBy: null },
      { title: /поставщик/i, assignee: null, deadline: null, assignedBy: /^Наталья$/ },
      { title: /копир/i, assignee: /^Артем$/, deadline: /двенадцатого февраля/i, dueDate: '2026-02-12' },
      { title: /сертификат/i, assignee: /^Артем$/, deadline: /первого марта/i, dueDate: '2026-03-01' },
      { title: /иконк/i, assignee: /^Юля$/, deadline: null, assignedBy: /^Артем$/ },
      { title: /договор/i, assignee: /^Наталья$/, deadline: /конца февраля/i, dueDate: '2026-02-28', assignedBy: null },
      { title: /жалоб/i, assignee: /^Кирилл$/, deadline: /две недели/i, dueDate: '2026-02-11' },
      { title: /терминал/i, assignee: /^Семен$/, deadline: /пятого февраля/i, dueDate: '2026-02-05' },
      { title: /касс/i, assignee: /^Артем$/, deadline: null },
      { title: /табличк/i, assignee: /^Юля$/, deadline: /пятниц/i, dueDate: '2026-01-30' },
      { title: /скатерт/i, assignee: /^Юля$/, deadline: null, assignedBy: null },
      { title: /продаж/i, assignee: /^Артем$/, deadline: /шестому февраля/i, dueDate: '2026-02-06', assignedBy: /^Наталья$/ },
    ],
    speakers: [
      { name: 'Наталья', gender: 'female' },
      { name: 'Артем', gender: 'male' },
      { name: 'Кирилл', gender: 'male' },
      { name: 'Семен', gender: 'male' },
      { name: 'Юля', gender: 'female' },
    ],
  },
];
