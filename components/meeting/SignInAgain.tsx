import Link from "next/link";
import { stayGuest } from "@/lib/client/store/session";

/** Вход перестал действовать. Без этого список гостя выглядел бы так, будто все встречи удалены. */
export function SignInAgain() {
  return (
    <div className="empty glass arrive">
      <p>Вы вышли из аккаунта. Войдите снова</p>
      <div className="acts">
        <Link className="btn main" href="/login">
          <span className="tx">Войти</span>
        </Link>
        <button type="button" className="btn quiet" onClick={stayGuest}>
          <span className="tx">Остаться без входа</span>
        </button>
      </div>
    </div>
  );
}
