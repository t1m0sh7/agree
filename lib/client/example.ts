import type { MeetingSummary } from "@/lib/schema";

export const EXAMPLE_TEXT =
  "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";

/** Настоящий ответ модели на этот текст, записанный один раз. Пример не тратит ни попытку, ни деньги. */
export const EXAMPLE_ANSWER: MeetingSummary = {
  title: "Выпуск первой версии",
  summary: "Договорились выпустить первую версию в пятницу. Аня подготовит макет, а Борис проверит форму.",
  speakers: [],
  tasks: [
    {
      title: "Подготовить макет",
      assignee: "Аня",
      deadline: null,
      dueDate: null,
      assignedBy: null,
      approach: null,
      quote: "Аня подготовит макет",
    },
    {
      title: "Проверить форму",
      assignee: "Борис",
      deadline: null,
      dueDate: null,
      assignedBy: null,
      approach: null,
      quote: "Борис проверит форму.",
    },
  ],
};
