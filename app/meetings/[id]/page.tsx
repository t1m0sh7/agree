import type { Metadata } from "next";
import { MeetingPage } from "@/components/meeting/MeetingPage";

export const metadata: Metadata = { title: "Встреча" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MeetingPage key={id} id={id} />;
}
