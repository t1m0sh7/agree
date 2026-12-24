import type { ReactNode } from "react";

/** Шапка раздела: заголовок выезжает из маски, справа действия. */
export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="head">
      <div>
        <h1>
          <span className="mask">
            <span>{title}</span>
          </span>
        </h1>
        {sub ? <p>{sub}</p> : null}
      </div>
      {children ? <div className="acts">{children}</div> : null}
    </header>
  );
}
