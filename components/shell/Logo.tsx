/** Рукопожатие. Просветы вырезаны маской, поэтому знак ложится на любой фон. */
export function Logo() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <mask id="handshake" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
        <g transform="translate(31.4 33.2) scale(1.150) translate(-32.5 -34.5)">
          <path
            d="M13 29L24 19.5H32"
            stroke="#fff"
            strokeWidth="12"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M38 31.5L49 42"
            stroke="#fff"
            strokeWidth="9.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M36 48.5l2.8 2.8"
            stroke="#000"
            strokeWidth="15.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M36 48.5l2.8 2.8"
            stroke="#fff"
            strokeWidth="9"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M27.5 46.5l2.8 2.8"
            stroke="#000"
            strokeWidth="15.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M27.5 46.5l2.8 2.8"
            stroke="#fff"
            strokeWidth="9"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M19.5 40.5l2.8 2.8"
            stroke="#000"
            strokeWidth="15.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M19.5 40.5l2.8 2.8"
            stroke="#fff"
            strokeWidth="9"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M54 28L39 18L27.5 29"
            stroke="#000"
            strokeWidth="18.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M54 28L39 18L27.5 29"
            stroke="#fff"
            strokeWidth="11"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </g>
      </mask>
      <path d="M0 0h64v64H0z" fill="currentColor" mask="url(#handshake)" />
    </svg>
  );
}
