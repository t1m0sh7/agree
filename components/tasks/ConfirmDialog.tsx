"use client";

import { useEffect, useId, useRef } from "react";
import { Kept } from "@/components/ui/Fold";

type Props = { open: boolean; title: string; text: string; action: string; onConfirm: () => void; onClose: () => void };

/** Вопрос перед действием, которое нельзя отменить. */
export function ConfirmDialog({ open, title, text, action, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (open) dialog.current!.showModal();
    else dialog.current!.close();
  }, [open]);

  function confirm() {
    dialog.current?.close();
    onConfirm();
  }

  return (
    <dialog
      ref={dialog}
      className="sure glass"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && dialog.current.close()}
    >
      <Kept open={open}>
        <h2 id={titleId}>{title}</h2>
        <p>{text}</p>
        <div className="acts">
          <button type="button" className="btn quiet" autoFocus onClick={() => dialog.current?.close()}>
            <span className="tx">Отмена</span>
          </button>
          <button type="button" className="btn main" onClick={confirm}>
            <span className="tx">{action}</span>
          </button>
        </div>
      </Kept>
    </dialog>
  );
}
