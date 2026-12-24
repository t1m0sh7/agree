import type { Speaker } from "@/lib/schema";

type Props = { name: string; gender: Speaker["gender"]; size?: number; className?: string };

/** Знак участника: квадрат мужской, круг женский, ромб не определен. Это картинка, имя пишем рядом. */
export function Sign({ name, gender, size = 30, className = "" }: Props) {
  // «Участник 2» узнаем по номеру, остальных по первой букве
  const mark = name.match(/\d+$/)?.[0] ?? [...name.trim()][0]?.toUpperCase();
  return (
    <svg
      className={`sign ${className}`}
      viewBox="0 0 30 30"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {gender === "male" ? (
        <rect x="2" y="2" width="26" height="26" rx="6" />
      ) : gender === "female" ? (
        <circle cx="15" cy="15" r="13.4" />
      ) : (
        <rect x="4" y="4" width="22" height="22" rx="4" transform="rotate(45 15 15)" />
      )}
      <text x="15" y="20.3">
        {mark}
      </text>
    </svg>
  );
}
