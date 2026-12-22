/**
 * Where films and photographs are served from. They are not in this repository: see
 * docs/adr/0004-look-without-old-files.md. Today's site has them until our own storage exists.
 */
export const MEDIA_URL =
  process.env['NEXT_PUBLIC_MEDIA_URL'] ?? 'https://www.rodnapamet.bg/images/';

const at = (file: string) => new URL(file, MEDIA_URL).href;

export const MEDIA = {
  meadow: {
    film: at('1030471361hd.mp4'),
    /** Its first moment. Today's site does not have this one. */
    still: { src: at('meadow.jpg'), width: 1280, height: 720 },
  },
  /** The film about what we collect. */
  film: [
    { src: at('initials.mp4'), type: 'video/mp4' },
    { src: at('initial.webm'), type: 'video/webm' },
  ],
  house: { src: at('snimkakushta.png'), width: 800, height: 332 },
  letters: {
    wide: { src: at('RP-1680x900-02.png'), width: 1680, height: 900 },
    tall: { src: at('RP-900x1680-02.png'), width: 900, height: 1680 },
  },
  forest: at('dmitry-gladkikh-Mh0JvfFj_CM-unsplash.jpg'),
  /** An old street with a blue house, and a tree seen from its foot. */
  village: at('ivan-nedelchev-m11m_C4SQZk-unsplash.jpg'),
  tree: at('jeremy-bishop-EwKXn5CapA4-unsplash.jpg'),
} as const;

/** Every picture in the list above. The site makes smaller copies of these, and of no others. */
export const PHOTOGRAPHS = JSON.stringify(MEDIA).match(/[^"]+\.(?:jpg|png)/gu) ?? [];
