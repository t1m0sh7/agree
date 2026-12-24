import type { Metadata } from "next";
import { Suspense } from "react";
import { TasksView } from "@/components/tasks/TasksView";

export const metadata: Metadata = { title: "Задачи" };

export default function Page() {
  // Фильтр читается из адреса, а при сборке адреса с параметрами еще нет.
  return (
    <Suspense>
      <TasksView />
    </Suspense>
  );
}
