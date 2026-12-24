import { createValue } from "./value";

/**
 * Текст и дата из поля на главной: переживают переход в другой раздел.
 * date: null, пока дату не трогали (тогда это сегодня).
 */
export const draft = createValue<{ text: string; date: string | null }>({ text: "", date: null });

export const clearDraft = () => draft.set(draft.initial());
