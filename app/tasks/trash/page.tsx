import type { Metadata } from "next";
import { TrashView } from "@/components/tasks/TrashView";

export const metadata: Metadata = { title: "Корзина" };

export default function Page() {
  return <TrashView />;
}
