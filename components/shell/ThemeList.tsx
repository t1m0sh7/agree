import { useEffect, type CSSProperties } from "react";
import { setTheme, THEMES, useTheme } from "@/components/shell/theme";

/** Образцы трех тем. Где и как они раскрываются, решает lib/client/motion/dock.ts. */
export function ThemeList({ open }: { open: boolean }) {
  const current = useTheme();

  useEffect(() => {
    const { bar } = THEMES.find(({ id }) => id === current)!;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bar);
  }, [current]);

  return (
    <div
      className="menu-themes"
      id="themes"
      role="group"
      aria-label="Тема оформления"
      inert={!open}
    >
      {/* Окно шириной с раскрытую часть полосы: за ее край образец не выйдет ни на одном кадре */}
      <div className="menu-fan">
        {THEMES.map(({ id, name, swatch: [back, accent] }) => (
          <button
            key={id}
            type="button"
            aria-label={name}
            aria-pressed={id === current}
            onClick={(event) => id !== current && setTheme(id, event.currentTarget)}
          >
            <i style={{ "--back": back, "--accent": accent } as CSSProperties} />
          </button>
        ))}
      </div>
    </div>
  );
}
