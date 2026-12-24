import Link from "next/link";
import { PageHead } from "@/components/meeting/PageHead";

/** Для сайта не заданы ключи Supabase. Ссылок сюда нет, но адрес можно набрать руками. */
export function NoAccounts() {
  return (
    <section className="view">
      <PageHead title="Вход не подключен" />
      <div className="empty glass">
        <p>Сервис работает и без него: встречи хранятся в этом браузере</p>
        <Link className="btn main" href="/">
          <span className="tx">Новая встреча</span>
        </Link>
      </div>
    </section>
  );
}
