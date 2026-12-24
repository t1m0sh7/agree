type Props = { message: string; onRetry: () => void };

export function Failure({ message, onRetry }: Props) {
  return (
    <div className="fail glass arrive" role="alert">
      <p>{message}</p>
      <button type="button" className="btn main" onClick={onRetry}>
        Повторить
      </button>
    </div>
  );
}
