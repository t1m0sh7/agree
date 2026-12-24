import { useEffect, useRef, useState } from "react";
import { checkFile, decodeText, type FileKind } from "@/lib/client/read-file";
import { requestTranscript } from "@/lib/client/request-transcript";
import { draft } from "@/lib/client/store/draft";
import { session, startSession } from "@/lib/client/store/session";

const EXAMPLE_TEXT =
  "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";

export type Source =
  | { status: "idle" }
  | { status: "asking"; question: string; onAgree: () => void }
  | { status: "reading"; name: string; isAudio: boolean; sent: number } // sent: какая часть файла отправлена, от 0 до 1
  | { status: "problem"; message: string; canSignIn?: boolean };

/** Откуда еще берется текст, кроме рук: пример и файл. Свой текст человека заменяем только с его согласия. */
export function useSource(onText: (text: string) => void) {
  const [source, setSource] = useState<Source>({ status: "idle" });
  const reading = useRef<AbortController | null>(null);
  useEffect(() => () => reading.current?.abort(), []); // ушли со страницы: запись больше не нужна

  const reset = () => setSource({ status: "idle" });

  function replace(question: string, action: () => void) {
    const { text } = draft.get(); // текст прямо сейчас: пока проверяли файл, его могли дописать
    const hasOwnText = text.trim() !== "" && text !== EXAMPLE_TEXT;
    if (hasOwnText) setSource({ status: "asking", question, onAgree: action });
    else action();
  }

  function put(value: string) {
    reset();
    onText(value);
  }

  async function attach(file: File) {
    const checked = checkFile(file);
    if ("problem" in checked) return setSource({ status: "problem", message: checked.problem });
    if (checked.kind === "audio") {
      await startSession();
      if (session.get().status !== "user") {
        return setSource({ status: "problem", message: "Аудио доступно после входа", canSignIn: true });
      }
    }
    replace(`Заменить введенный текст файлом «${file.name}»?`, () => read(file, checked.kind));
  }

  async function read(file: File, kind: FileKind) {
    const controller = new AbortController();
    reading.current = controller;
    const show = (sent: number) =>
      controller.signal.aborted || setSource({ status: "reading", name: file.name, isAudio: kind === "audio", sent });
    show(0);
    try {
      if (kind === "text") {
        const value = decodeText(new Uint8Array(await file.arrayBuffer()));
        if (value === null) throw new Error("Это не текстовый файл");
        return put(value);
      }
      const { transcript, notice } = await requestTranscript(file, { onProgress: show, signal: controller.signal });
      put(transcript);
      if (notice) setSource({ status: "problem", message: notice }); // запись вошла не целиком
    } catch (error) {
      if (controller.signal.aborted) return;
      // Свои сообщения уже написаны для человека, а браузер объясняет сбой чтения по-английски.
      const message = error instanceof DOMException ? "Не удалось прочитать файл" : (error as Error).message;
      setSource({ status: "problem", message });
    }
  }

  function cancel() {
    reading.current?.abort();
    reset();
  }

  return {
    source,
    attach,
    cancel,
    insertExample: () => replace("Заменить введенный текст примером?", () => put(EXAMPLE_TEXT)),
  };
}
