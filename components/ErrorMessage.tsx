type Props = { message: string; onRetry: () => void };

export function ErrorMessage({ message, onRetry }: Props) {
  return (
    <div className="error" role="alert">
      <p className="error-text">{message}</p>
      <button type="button" className="button" onClick={onRetry}>
        Повторить
      </button>
    </div>
  );
}
