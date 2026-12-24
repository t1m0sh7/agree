import { Home } from "@/components/home/Home";
import { AUDIO_LIMIT } from "@/lib/server/limits";

export default function Page() {
  return <Home audioPerDay={AUDIO_LIMIT} />;
}
