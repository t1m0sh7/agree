import Link from "next/link";

type Props = { message: string; onRetry: () => void; canSignIn: boolean };

export function Failure({ message, onRetry, canSignIn }: Props) {
  return (
    <div className="fail glass arrive" role="alert">
      <p>{message}</p>
      <div className="acts">
        <button type="button" className={canSignIn ? "btn quiet" : "btn main"} onClick={onRetry}>
          Повторить
        </button>
        {canSignIn ? (
          <Link className="btn main" href="/login">
            Войти
          </Link>
        ) : null}
      </div>
    </div>
  );
}
