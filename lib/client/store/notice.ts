import { createValue } from "./value";

/** Короткое сообщение над меню. undo есть, если действие можно отменить. */
export type Notice = { id: number; text: string; undo?: () => void };

export const notice = createValue<Notice | null>(null);

let lastId = 0;

export const notify = (text: string, undo?: () => void) => notice.set({ id: ++lastId, text, undo });
