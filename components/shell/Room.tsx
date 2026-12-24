/** Стена переговорной со светом из окна: он и делает стекло видимым. */
const WINDOWS = [430, 1080];
const PANES = WINDOWS.flatMap((x) =>
  [0, 1, 2].flatMap((column) =>
    [0, 1, 2, 3].map((row) => ({ x: x + column * 166, y: 40 + row * 262, row })),
  ),
);
const BLUR = [2.5, 4, 7, 11]; // чем ниже по стене, тем мягче край света

export function Room() {
  return (
    <div className="room" aria-hidden="true">
      <svg className="light" viewBox="0 0 1800 1100" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="beam" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1100">
            <stop offset="0" stopOpacity=".95" />
            <stop offset=".45" stopOpacity=".62" />
            <stop offset="1" stopOpacity=".1" />
          </linearGradient>
          {BLUR.map((radius, row) => (
            <filter key={row} id={`pane-${row}`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation={radius} />
            </filter>
          ))}
        </defs>
        <g transform="translate(330 0) skewX(-24)">
          {PANES.map(({ x, y, row }) => (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width="150"
              height="246"
              filter={`url(#pane-${row})`}
            />
          ))}
        </g>
      </svg>
    </div>
  );
}
