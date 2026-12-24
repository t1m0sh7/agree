import Link from "next/link";
import { formatDay } from "@/lib/client/dates";
import type { TaskRow } from "@/lib/client/tasks";

/** Откуда взялась задача: слова со встречи, а в общем списке еще и сама встреча. */
export function TaskDetails({ row: { task, meeting }, withMeeting }: { row: TaskRow; withMeeting?: boolean }) {
  return (
    <div className="why">
      <i className="rule" />
      <dl>
        {withMeeting ? (
          <>
            <div>
              <dt>Встреча</dt>
              <dd>
                {formatDay(meeting.date)}, <Link href={`/meetings/${meeting.id}`}>открыть встречу</Link>
              </dd>
            </div>
            <div>
              <dt>Резюме</dt>
              <dd>{firstSentences(meeting.summary)}</dd>
            </div>
          </>
        ) : null}
        {task.quote ? (
          <div>
            <dt>Цитата</dt>
            <dd>«{task.quote}»</dd>
          </div>
        ) : null}
        {task.deadline ? (
          <div>
            <dt>Срок</dt>
            <dd>На встрече сказали: «{task.deadline}»</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

const firstSentences = (text: string) =>
  (text.match(/[^.!?]+[.!?]+/g) ?? [text]).slice(0, 2).join("").trim();
