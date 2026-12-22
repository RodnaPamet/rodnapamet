# 0004. The look is redrawn, and films and photos stay outside

- **Date:** 2026-12-21
- **Decided by:** session for step 2.1
- **Status:** accepted

## Situation

The site must keep its look. Today's cloth, zigzag and parchment pictures have no known author or
licence, and this repository is public with a permanent history (G11, G13). Together they also weigh
2.7 MB on every first visit.

## Decision

- **Textures are drawn by our own code** in `tooling/textures`, in the same colours and with the same
  repeat as the old ones. The results are committed in `packages/ui/assets/textures` and weigh about
  250 KB. A test draws them again and compares, so nobody can replace one by hand.
- **Fonts come from npm** (`@fontsource`, OFL-1.1) and are served from our own address. They are the
  same two typefaces as today.
- **The logo and the mark** belong to РоднаПамет and are the only pictures taken from the old site.
- **Films and photographs are not in this repository.** The site loads them from an address set by
  `NEXT_PUBLIC_MEDIA_URL`. Until our own storage exists (4.4), that is today's site.
- **Visitors get smaller copies** that our own server makes (AVIF or WebP, in the width of their screen). It does
  so only for the photographs listed in `apps/web/src/media.ts`, or anybody could make it work for them.
- **A film waits.** Everybody first sees a picture of its first moment. The film weighs hundreds of times more, and
  on a slow phone line it would keep the page empty for seconds (2H).

## Other options

- _Commit the old pictures._ Fastest, and exact. Their origin may never be found, and a file cannot be
  taken back out of a public history.
- _Buy stock textures._ Most licences do not allow passing the files on, which a public repository does.

## Consequences

The cloth is not identical thread by thread. Ivaylo compares old and new side by side (2.4).
