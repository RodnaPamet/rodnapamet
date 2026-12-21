/**
 * The look of РоднаПаметъ in numbers, for the web and for the mobile app. The web reads them as CSS
 * variables from styles/tokens.css, which "pnpm tokens" writes. Where each came from is in
 * docs/design/tokens.md.
 */
export const COLOUR = {
  ink: '#000000',
  inkSoft: '#3d2b14',
  white: '#ffffff',
  /** The parchment where text usually lies, for places that have no picture. */
  paper: '#e3c580',
  paperLight: '#eedda5',
  /** The darkest parchment that still has text on it. */
  paperDark: '#d6a856',
  heading: '#fce896',
  gold: '#daa520',
  red: '#d20c07',
  redCloth: '#cf2411',
  greenCloth: '#185f22',
  /** Links and errors on parchment: the red of the site, darker, so that it can be read. */
  link: '#8a0904',
  linkOnPill: '#a80a05',
  mapFill: '#37855f',
  mapActive: '#0b5a3c',
  mapBorder: '#f6efd2',
  success: '#0a4a2b',
} as const satisfies Record<string, `#${string}`>;

/** Sizes in pixels at the normal text size. On the web they grow with the reader's own setting. */
export const TEXT_SIZE = {
  small: 14,
  body: 16,
  menu: 20,
  lead: 21,
  headingGreen: 29.33,
  headingRed: 42.67,
} as const satisfies Record<string, number>;

export const LINE_HEIGHT = {
  body: 1.36,
  headingGreen: 42.67,
  headingRed: 56,
} as const satisfies Record<string, number>;

export const SPACE = {
  /** Smallest side of anything that can be pressed. */
  target: 44,
  gutter: 10,
  section: 26.67,
  header: 60,
  /** The widest a column of text becomes. */
  page: 1024,
  film: 640,
  map: 600,
} as const satisfies Record<string, number>;

/** From these widths on the page has more room. */
export const BREAKPOINT = { tablet: 768, laptop: 992, desktop: 1200 } as const;

export const FONT = { text: 'Alegreya Variable', heading: 'Ponomar' } as const;

export const SHADOW = {
  heading: '4px 4px 4px #000',
  link: '1px 1px 1px #888',
  film: '3px 3px 3px #777',
  pill: '5px 5px 5px #7777',
} as const satisfies Record<string, string>;
