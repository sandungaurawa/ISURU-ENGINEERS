// Presentation groups only. Customer-defined job types remain usable without setup.
export const families = [
  ['All work', 'සියල්ල'],
  ['Gates & doors', 'ගේට්ටු සහ දොරවල්'],
  ['Structures', 'ඉදිකිරීම්'],
  ['Furniture & storage', 'ගෘහ භාණ්ඩ සහ ගබඩා'],
  ['Other work', 'වෙනත් වැඩ'],
] as const

const drawings: [RegExp, number, string][] = [
  [
    /sliding gate/i,
    1,
    'M5 42H71M9 36V12H57V36ZM15 12V36M21 12V36M27 12V36M33 12V36M39 12V36M45 12V36M51 12V36M61 24H72L68 20M72 24L68 28M15 39a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M45 39a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  ],
  [
    /steel gate/i,
    1,
    'M7 43V12H12V43M64 43V12H69V43M12 19H64V39H12ZM12 23H64M12 28H64M12 33H64M26 19V39M50 19V39M38 19V39',
  ],
  [
    /gate/i,
    1,
    'M6 43V14H11V43M65 43V14H70V43M11 21Q38 1 65 21V40H11ZM38 11V40M18 17V40M25 14V40M32 12V40M44 12V40M51 14V40M58 17V40M11 33H65',
  ],
  [
    /roller door/i,
    1,
    'M13 43V10H63V43H58V16H18V43ZM18 21H58M18 26H58M18 31H58M18 36H58M18 41H58M13 16H63',
  ],
  [
    /grill|security bar/i,
    1,
    'M14 8H62V44H14ZM19 13H57V39H19ZM28 13V39M38 13V39M48 13V39M19 26H57M28 26L38 13L48 26L38 39Z',
  ],
  [
    /aluminium/i,
    1,
    'M10 10H66V42H10ZM14 14H35V38H14ZM41 14H62V38H41ZM19 24L25 18M20 30L30 20M47 26L54 19M51 29L57 23',
  ],
  [/door|window/i, 1, 'M13 44V7H38V44ZM17 11H34V40H17ZM29 26H32M43 12H65V34H43ZM54 12V34M43 23H65'],
  [
    /roof|canop/i,
    2,
    'M6 23L24 10H59L71 23H41L24 10M6 23H41M11 23V43M40 23V43M66 23V39M32 10L48 23M41 10L56 23M50 10L64 23M11 31L19 23M40 31L32 23',
  ],
  [
    /rail|stair/i,
    2,
    'M8 42H23V35H38V28H53V21H68M12 42V28L65 4V21M12 33L65 9M22 24V41M32 19V35M43 14V28M54 9V21',
  ],
  [
    /structur|truss|shed/i,
    2,
    'M7 44V22L38 6L69 22V44M7 22H69M17 17L23 22L30 10L38 22L46 10L53 22L59 17M7 32L17 22M69 32L59 22M3 44H12M64 44H73',
  ],
  [
    /rack|shel/i,
    3,
    'M14 45V12L25 6H62V39L51 45V12H14M51 12L62 6M25 6V39L14 45H51M14 23H51L62 17H25L14 23M14 34H51L62 28H25L14 34M25 39H62',
  ],
  [
    /pantry|cupboard/i,
    3,
    'M9 9H67V23H9ZM28 9V23M48 9V23M7 28H69M10 28V44H66V28M29 28V44M47 28V44M29 36H47M24 34V38M52 34V38',
  ],
  [
    /furniture|table|bench/i,
    3,
    'M9 21L23 12H67L53 21H9V25H53L67 16V12M53 21V44H49V25M12 25V44H16V25M63 19V36H59V22M23 25V36M16 37H49M53 37L59 33',
  ],
  [
    /weld|repair/i,
    4,
    'M10 12L16 6L36 26L30 32ZM33 29L40 36M7 42H69M7 46H69M43 29V18M49 32L59 22M51 37H65M37 37L30 36M11 11Q1 21 13 29',
  ],
]
export function workDrawing(name: string) {
  const match = drawings.find(([pattern]) => pattern.test(name))
  return {
    family: match?.[1] ?? 4,
    path:
      match?.[2] ??
      'M11 18L43 6L65 14V35L33 47L11 39ZM11 18L33 26V47M33 26L65 14M16 25L28 29V40L16 36Z',
  }
}
export function JobTypeSketch({ path }: { path: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 76 52"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-14 w-20 shrink-0 rounded-lg bg-(--brand-sand) p-1 text-(--brand-brown-dark)"
    >
      <path d={path} />
    </svg>
  )
}
