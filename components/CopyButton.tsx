import { useEffect, useState } from "react";

const COPIED_LABEL_MS = 2_000;

export function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), COPIED_LABEL_MS);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      // Без HTTPS или разрешения буфер недоступен: вызов бросит ошибку.
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="copy">
      <button
        type="button"
        className={state === "copied" ? "button is-copied" : "button"}
        onClick={copy}
      >
        {state === "copied" ? "Скопировано" : "Скопировать"}
      </button>
      {state === "failed" ? (
        <p className="copy-error">
          Не удалось скопировать. Выделите текст результата и скопируйте его вручную.
        </p>
      ) : null}
    </div>
  );
}
