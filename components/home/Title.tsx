import type { CSSProperties } from "react";
import { Fold } from "@/components/ui/Fold";

const TITLE = "О чем договорились на встрече?";

/** Вопрос на пустом экране: слова по очереди наводятся на резкость. Читалка получает его одной фразой. */
export function Title({ visible }: { visible: boolean }) {
  return (
    <>
      <h1 className="sr">{TITLE}</h1>
      <Fold open={visible}>
        <p className="ask" aria-hidden="true">
          {TITLE.split(" ").map((word, index) => (
            <span key={index}>
              <span className="word" data-word={word} style={{ "--i": index } as CSSProperties}>
                <span>{word}</span>
              </span>{" "}
            </span>
          ))}
        </p>
      </Fold>
    </>
  );
}
