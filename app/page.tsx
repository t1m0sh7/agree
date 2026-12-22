import { MeetingSummarizer } from "@/components/MeetingSummarizer";

export default function Home() {
  return (
    <main className="page">
      <header className="page-header">
        <h1 className="page-title">О чем договорились на встрече</h1>
        <p className="page-lead">
          Вставьте расшифровку разговора и получите краткое резюме и список задач.
        </p>
      </header>
      <MeetingSummarizer />
    </main>
  );
}
