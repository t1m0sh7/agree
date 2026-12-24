import Link from "next/link";
import type { Source } from "./use-source";

/** Под полем: вопрос перед заменой текста, ход загрузки файла или почему файл не подошел. */
export function SourceNote({ source, onCancel }: { source: Source; onCancel: () => void }) {
  if (source.status === "asking") {
    return (
      <div className="strip glass arrive" role="group" aria-labelledby="replace-question">
        <p id="replace-question">{source.question}</p>
        <div className="acts">
          <button type="button" className="btn quiet" onClick={source.onAgree}>
            Заменить
          </button>
          <button type="button" className="btn quiet" autoFocus onClick={onCancel}>
            Оставить мой текст
          </button>
        </div>
      </div>
    );
  }
  if (source.status === "reading") {
    const isSent = source.sent === 1;
    return (
      <div className="strip glass arrive upload">
        <p>
          <span role="status">{isSent ? `Расшифровываем «${source.name}»` : `Загружаем «${source.name}»`}</span>
          {source.isAudio ? <small>Не уходите с этой страницы, иначе расшифровка прервется</small> : null}
        </p>
        {/* Сколько займет расшифровка, неизвестно: полоса без значения. */}
        <progress aria-label="Ход загрузки" value={isSent ? undefined : source.sent} />
        <button type="button" className="btn quiet" onClick={onCancel}>
          Отмена
        </button>
      </div>
    );
  }
  if (source.status === "problem") {
    return (
      <div className="strip glass arrive" role="alert">
        <p>{source.message}</p>
        <div className="acts">
          {source.canSignIn ? (
            <Link className="btn main" href="/login">
              Войти
            </Link>
          ) : null}
          <button type="button" className="btn quiet" onClick={onCancel}>
            Понятно
          </button>
        </div>
      </div>
    );
  }
  return null;
}
