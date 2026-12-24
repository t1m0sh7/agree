"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { notify } from "@/lib/client/store/notice";

export function CopyButton({ text, label, className = "btn quiet" }: { text: string; label: string; className?: string }) {
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), 2_000);
    return () => clearTimeout(timer);
  }, [isCopied]);

  async function copy() {
    try {
      // Без HTTPS или разрешения буфер недоступен: вызов бросит ошибку.
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
    } catch {
      notify("Не удалось скопировать. Выделите текст и скопируйте его вручную");
    }
  }

  return (
    <button type="button" className={className} onClick={copy}>
      <Icon name={isCopied ? "check" : "copy"} />
      <span className="tx" aria-live="polite">
        {isCopied ? "Скопировано" : label}
      </span>
    </button>
  );
}
