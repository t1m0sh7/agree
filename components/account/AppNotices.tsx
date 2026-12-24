"use client";

import { usePathname } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { fadeOut } from "@/lib/client/motion/fade-out";
import { plural } from "@/lib/client/plural";
import { notice, type Notice } from "@/lib/client/store/notice";
import { useValue } from "@/lib/client/store/value";
import { useGuestMeetings } from "./use-guest-meetings";
import "./account.css";

const SHOW_MS = 3_500;
const SHOW_WITH_UNDO_MS = 7_000;

/** Сообщения над меню, одни на все страницы. */
export function AppNotices() {
  const current = useValue(notice);
  const [isDeclined, setIsDeclined] = useState(false);
  return (
    <>
      {/* Область всегда на странице, иначе читалка не объявит первое сообщение. */}
      <div role="status">{current ? <Toast key={current.id} notice={current} /> : null}</div>
      {current || isDeclined ? null : <MoveQuestion onDecline={() => setIsDeclined(true)} />}
    </>
  );
}

function Toast({ notice: shown }: { notice: Notice }) {
  const { text, undo } = shown;
  const box = useRef<HTMLDivElement>(null);

  async function leave() {
    await fadeOut(box.current!);
    if (notice.get() === shown) notice.set(null); // могло прийти следующее
  }

  function takeBack() {
    if (box.current!.inert) return; // уже уходит
    void leave();
    undo?.();
  }

  const hideNow = useEffectEvent(leave);
  // Пока на сообщении курсор или фокус, оно не исчезает.
  // На телефоне :hover залипает после касания, поэтому там смотрим только на фокус.
  useEffect(() => {
    const held = matchMedia("(hover: hover)").matches ? ":hover, :focus-within" : ":focus-within";
    const isHeld = () => box.current?.matches(held);
    let timer = setTimeout(function hide() {
      if (isHeld()) timer = setTimeout(hide, 1_500);
      else void hideNow();
    }, undo ? SHOW_WITH_UNDO_MS : SHOW_MS);
    return () => clearTimeout(timer);
  }, [undo]);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!undo || !(event.ctrlKey || event.metaKey) || event.code !== "KeyZ") return;
    if ((event.target as HTMLElement).matches("input, textarea")) return;
    event.preventDefault();
    takeBack();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", listener);
    return () => removeEventListener("keydown", listener);
  }, []);

  return (
    <div className="toast glass arrive" ref={box}>
      <span className="notice-text">{text}</span>
      {undo ? (
        <button type="button" className="btn quiet" onClick={takeBack}>
          <span className="tx">Вернуть</span>
        </button>
      ) : null}
    </div>
  );
}

function MoveQuestion({ onDecline }: { onDecline: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const { count, isMoving, move } = useGuestMeetings();
  const isOnAccountPage = usePathname() === "/account"; // там об этом отдельный блок
  if (count === 0 || isOnAccountPage) return null;

  return (
    <div ref={box} className="toast glass arrive move-question" role="group" aria-label="Встречи из этого браузера">
      <span className="notice-text">Перенести {plural(count, "встречу", "встречи", "встреч")} в аккаунт?</span>
      <button type="button" className="btn quiet" onClick={() => fadeOut(box.current!).then(onDecline)}>
        <span className="tx">Не сейчас</span>
      </button>
      <button type="button" className="btn main" disabled={isMoving} onClick={move}>
        <span className="tx">Перенести</span>
      </button>
    </div>
  );
}
