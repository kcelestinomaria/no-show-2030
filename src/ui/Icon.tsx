import type { ReactElement } from 'react';

// Inline 16px icons drawn with currentColor. Decorative by default: give the
// surrounding control the accessible name.

const paths = {
  arrow: <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />,
  back: <path d="M13 8H3M7 4 3 8l4 4" strokeLinecap="round" strokeLinejoin="round" />,
  check: <path d="m3.5 8.5 3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />,
  close: <path d="m4 4 8 8M12 4l-8 8" strokeLinecap="round" />,
  plus: <path d="M8 3.5v9M3.5 8h9" strokeLinecap="round" />,
  changed: (
    <>
      <path d="M12.5 6.5A4.75 4.75 0 0 0 3.6 6" strokeLinecap="round" />
      <path d="M3.5 9.5a4.75 4.75 0 0 0 8.9.5" strokeLinecap="round" />
      <path d="M12.8 3.5v3h-3M3.2 12.5v-3h3" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  restart: (
    <>
      <path d="M3 8a5 5 0 1 0 1.6-3.7" strokeLinecap="round" />
      <path d="M3.5 2.5v2.5H6" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  map: (
    <>
      <circle cx="4" cy="4.5" r="2" />
      <circle cx="12" cy="4.5" r="2" />
      <circle cx="8" cy="12" r="2" />
      <path d="M6 4.5h4M5 6.3l2 4M11 6.3l-2 4" strokeLinecap="round" />
    </>
  ),
  list: <path d="M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h0M2.5 8h0M2.5 12h0" strokeLinecap="round" />,
  help: (
    <>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M6.3 6.2a1.8 1.8 0 1 1 2.4 1.7c-.5.2-.7.6-.7 1.1v.4" strokeLinecap="round" />
      <circle cx="8" cy="11.6" r=".7" fill="currentColor" stroke="none" />
    </>
  ),
  sound: (
    <>
      <path d="M2.5 6h2.5l3.5-3v10L5 10H2.5V6Z" strokeLinejoin="round" />
      <path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.6a6 6 0 0 1 0 8.8" strokeLinecap="round" />
    </>
  ),
  mute: (
    <>
      <path d="M2.5 6h2.5l3.5-3v10L5 10H2.5V6Z" strokeLinejoin="round" />
      <path d="m11 6 4 4M15 6l-4 4" strokeLinecap="round" />
    </>
  ),
  factory: <path d="M1.5 14V7l4 2.5V7l4 2.5V4h3v10h-11Z" strokeLinejoin="round" />,
} satisfies Record<string, ReactElement>;

export type IconName = keyof typeof paths;

export const iconNames = Object.keys(paths) as IconName[];

export interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  /** Set only when the icon is the sole content of a control and carries meaning. */
  title?: string;
}

export function Icon({ name, size = 16, className, title }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      focusable="false"
    >
      {title && <title>{title}</title>}
      {paths[name]}
    </svg>
  );
}
