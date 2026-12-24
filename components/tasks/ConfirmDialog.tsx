"use client";

import { useEffect, useRef } from "react";

type Props = { title: string; text: string; action: string; onConfirm: () => void; onClose: () => void };

/** Вопрос перед действием, которое нельзя отменить. Показан, пока компонент на странице. */
export function ConfirmDialog({ title, text, action, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => dialog.current?.showModal(), []);

  function confirm() {
    dialog.current?.close();
    onConfirm();
  }

  return (
    <dialog
      ref={dialog}
      className="sure glass"
      aria-label={title}
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && dialog.current.close()}
    >
      <h2>{title}</h2>
      <p>{text}</p>
      <div className="acts">
        <button type="button" className="btn quiet" autoFocus onClick={() => dialog.current?.close()}>
          <span className="tx">Отмена</span>
        </button>
        <button type="button" className="btn main" onClick={confirm}>
          <span className="tx">{action}</span>
        </button>
      </div>
    </dialog>
  );
}
