import { CopyButton } from "@/components/CopyButton";
import { TaskList } from "@/components/TaskList";
import { formatSummary } from "@/lib/client/format-summary";
import type { MeetingSummary } from "@/lib/schema";

type Props = { summary: MeetingSummary; isOutdated: boolean };

export function SummaryResult({ summary, isOutdated }: Props) {
  return (
    <div className={isOutdated ? "result is-outdated" : "result"}>
      {isOutdated ? (
        <p className="result-outdated">
          Текст в поле изменился. Этот результат относится к прошлой версии текста.
        </p>
      ) : null}
      <section className="result-section" aria-labelledby="summary-heading">
        <h2 id="summary-heading" className="result-heading">
          Резюме встречи
        </h2>
        <p className="summary-text">{summary.summary}</p>
      </section>
      <section className="result-section" aria-labelledby="tasks-heading">
        <h2 id="tasks-heading" className="result-heading">
          Задачи
        </h2>
        <TaskList tasks={summary.tasks} />
      </section>
      <CopyButton text={formatSummary(summary)} />
    </div>
  );
}
