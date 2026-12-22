import { NO_TASKS_MESSAGE } from "@/lib/client/format-summary";
import type { Task } from "@/lib/schema";

export function TaskList({ tasks }: { tasks: Task[] }) {
  if (tasks.length === 0) return <p className="tasks-empty">{NO_TASKS_MESSAGE}</p>;

  return (
    <ul className="task-list">
      {tasks.map((task, index) => (
        <li key={index} className="task">
          <p className="task-title">{task.title}</p>
          {task.assignee || task.deadline ? (
            <div className="task-tags">
              {task.assignee ? (
                <span className="tag tag-assignee">
                  <span className="visually-hidden">Ответственный: </span>
                  {task.assignee}
                </span>
              ) : null}
              {task.deadline ? (
                <span className="tag tag-deadline">
                  <span className="visually-hidden">Срок: </span>
                  {task.deadline}
                </span>
              ) : null}
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
