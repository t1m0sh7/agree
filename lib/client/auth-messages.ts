// Коды Supabase и нашей базы превращаем в слова, по которым понятно, что делать.
const MESSAGES: Record<string, string> = {
  // Вход и регистрация
  invalid_credentials: "Почта или пароль не подходят. Проверьте их и попробуйте еще раз",
  user_already_exists: "Такой аккаунт уже есть. Войдите в него",
  email_exists: "Такой аккаунт уже есть. Войдите в него",
  email_not_confirmed: "Почта еще не подтверждена. Откройте ссылку из письма",
  email_address_invalid: "Такая почта не подходит. Проверьте адрес",
  validation_failed: "Проверьте почту: в адресе ошибка",
  weak_password: "Пароль слишком простой. Придумайте длиннее, хотя бы 8 символов",
  over_request_rate_limit: "Слишком много попыток. Подождите минуту и попробуйте еще раз",
  over_email_send_rate_limit: "Слишком много регистраций подряд. Подождите немного",
  signup_disabled: "Регистрация сейчас закрыта",
  // Команда
  not_allowed: "На это нет прав. Обновите страницу",
  already_in_team: "Вы уже состоите в другой команде. Сначала выйдите из нее",
  last_owner: "Вы владелец команды. Сначала передайте права другому участнику",
  invite_not_found: "Такого приглашения нет. Попросите новую ссылку",
  invite_used: "Этой ссылкой уже воспользовались. Попросите новую",
  invite_expired: "Срок приглашения истек. Попросите новую ссылку",
};

const UNKNOWN = "Не получилось. Проверьте интернет и попробуйте еще раз";

export function explainError(error: unknown): string {
  if (typeof error !== "object" || error === null) return UNKNOWN;
  const { code, message } = error as { code?: string; message?: string };
  return MESSAGES[code ?? ""] ?? MESSAGES[message ?? ""] ?? UNKNOWN;
}

/** После входа возвращаем только на приглашение: чужой адрес сюда подставить нельзя. */
export const safeNext = (next: string | null) => (next && /^\/invite\/[\w-]+$/.test(next) ? next : "/");
