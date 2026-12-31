const icons = {
  today: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <path d="M3 9h18m-13 5 2 2 5-5" />
    </>
  ),
  bars: (
    <>
      <path d="M5 14v5m7-10v10m7-15v15" strokeWidth="3.6" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.4" />
      <rect x="14" y="3" width="7" height="7" rx="1.4" />
      <rect x="3" y="14" width="7" height="7" rx="1.4" />
      <rect x="14" y="14" width="7" height="7" rx="1.4" />
    </>
  ),
  barbell: (
    <>
      <path d="M7 9v6m10-6v6M7 12h10M4 6v12m16-12v12M2 9v6m20-6v6" />
    </>
  ),
  nutrition: (
    <>
      <path d="M5 3v6a3 3 0 0 0 6 0V3M8 3v18m11 0V3c-3 2-4 5-4 10h4" />
    </>
  ),
  chart: (
    <>
      <path d="M3 4v16h18M6 14l4-5 4 3 6-7" />
    </>
  ),
  history: (
    <>
      <path d="M3.3 10a9 9 0 1 1 1.2 7M3 4v6h6m3-4v6l4 2" />
    </>
  ),
  guide: (
    <>
      <path d="M12 5c-3-2-6-2-10-1v15c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 1Zm0 0v15" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4m10-4v4M3 10h18" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5" />
    </>
  ),
  flame: (
    <>
      <path d="M13 2c1 6-5 6-3 12 2-1 3-3 4-4 4 3 5 5 4 8s-4 4-7 3C3 20 4 14 6 10c1 2 2 2 2 2 0-5 3-7 5-10Z" />
    </>
  ),
  protein: (
    <>
      <path d="M16 3a5 5 0 0 1 4 8l-3 3c-2 2-5 2-7 0l-4 4a2 2 0 1 1-3-2l5-4c-1-3 0-5 2-7 2-2 4-3 6-2Z" />
      <path d="m14 7 2-1" />
    </>
  ),
  shoe: (
    <>
      <path d="m5 5 4 4 3-2 3 6 6 3v3H3c-1-5 1-8 2-14Zm-1 11 8 1h8M11 10l-2 2m4 0-2 2" />
    </>
  ),
  weight: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M7 8c3-3 7-3 10 0l-3 4h-4Zm5 3 2-3" />
    </>
  ),
  play: (
    <>
      <path d="m8 4 12 8-12 8z" fill="currentColor" stroke="none" />
    </>
  ),
  pause: (
    <>
      <path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  timer: (
    <>
      <path d="M9 2h6m-3 0v3m6 1 2-2" />
      <circle cx="12" cy="14" r="8" />
      <path d="M12 9v5" />
    </>
  ),
  chevron: (
    <>
      <path d="m9 6 6 6-6 6" />
    </>
  ),
  down: (
    <>
      <path d="m6 9 6 6 6-6" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
  minus: (
    <>
      <path d="M5 12h14" />
    </>
  ),
  check: (
    <>
      <path d="m4 12 5 5L20 6" />
    </>
  ),
  close: (
    <>
      <path d="m5 5 14 14m0-14L5 19" />
    </>
  ),
  menu: (
    <>
      <path d="M3 6h18M3 12h18M3 18h18" />
    </>
  ),
  panel: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
    </>
  ),
  bolt: (
    <>
      <path d="m14 2-9 12h6l-1 8 9-13h-6z" />
    </>
  ),
  pulse: (
    <>
      <path d="M2 13h5l3-9 4 16 3-9 2 2h3" />
    </>
  ),
  walk: (
    <>
      <circle cx="14" cy="4" r="2" />
      <path d="m6 13 3-5 4-1 3 5 4 1m-8-4-2 7 5 5m-5-6-5 7" />
    </>
  ),
  grain: (
    <>
      <path d="m4 21 15-17M8 16c-6 0-5-4-5-6 4 0 6 2 5 6Zm4-4c-4-1-4-5-3-7 3 1 4 4 3 7Zm0 1c3-4 7-3 9-2-1 3-5 4-9 2Z" />
    </>
  ),
  drop: (
    <>
      <path d="M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13Z" />
    </>
  ),
  trash: (
    <>
      <path d="M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h16M4 17h16" />
      <circle cx="9" cy="7" r="2" fill="currentColor" />
      <circle cx="15" cy="17" r="2" fill="currentColor" />
    </>
  ),
  repeat: (
    <>
      <path d="M3 11a8 8 0 0 1 14-5l3 3m0-6v6h-6M21 13a8 8 0 0 1-14 5l-3-3m0 6v-6h6" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6m0-10v1" />
    </>
  ),
  edit: (
    <>
      <path d="m4 16 11-11 4 4L8 20l-5 1Zm9-9 4 4" />
    </>
  ),
}
export type IconName = keyof typeof icons
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icons[name]}
    </svg>
  )
}
export function BrandMark() {
  return (
    <svg className="brand-mark" aria-hidden="true" width="36" height="36" viewBox="0 0 180 180">
      <rect width="180" height="180" rx="43" fill="#171719" />
      <g transform="translate(24.4 29.2) scale(3.2)">
        <path fill="#ff275b" d="M2 32 14 6h7L9 32z" />
        <path fill="#b8ff00" d="M13 32 25 6h7L20 32z" />
        <path fill="#00e9f4" d="M24 32 32 15h7l-8 17z" />
      </g>
    </svg>
  )
}
