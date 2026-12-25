# 0027. Pages that list the places

- **Date:** 25 December 2026
- **Decided by:** session, step 4.3
- **Status:** accepted; how long a page is used was changed by [ADR 0032](0032-corrections-and-versions.md)

## Situation

The map on the home page is the entrance to the archive. Whoever can not see it, uses no script or comes from a
search engine needs the same as a list, and so do the places that the map does not show, because they lie
beyond today's borders.

The [list of places](0024-the-list-of-places.md) is in the database. The site is built without one, and on our
servers it may not write files.

## Decision

- **Regions, lands and municipalities have pages of their own.** `/oblast/gabrovo` lists municipalities, and
  `/oblast/gabrovo/tryavna` places, ordered by kind. `/zemya/makedoniya` orders them by the state of today,
  because that is where they are found now. The home page lists the lands below the map.
- **The address of a municipality is its Latin name.** Two that would share an address within a region or a land
  are a mistake in the list, and the tools that make it refuse them.
- **A page is made on its first visit and renewed after an hour.** The first visitor waits for the database,
  about a tenth of a second. Later ones do not, and if the database is away they still get the last page.
- **Such pages stay in memory.** `cache-handler.ts` writes none of them to disk. It names the scripts of a
  page before the first visitor gets it, so all of them have the rules of
  [ADR 0010](0010-content-policy.md).
- **The proxy knows which municipalities there are.** Next.js answers "not found" from within a page with an
  empty document that only a script fills. So the proxy asks first, from a list that it keeps for ten minutes.
- **The whole site shares one set of connections.** Next.js loads the same file once for the pages, once for the
  API and once for the proxy. Three sets would need more connections than our server allows.
- **The tests in real browsers have a database**, with the same list as visitors will see.

## Other options

- _All pages when the site is built._ They would need the list in the image. It would be there twice, and a
  corrected name would need a new version.
- _A page that is made for each visit._ It is slower, needs the database every time, and changes hardly ever.
- _The lands on the map._ The drawing shows the regions of today. The large map will show both.

## Consequences

- A correction in the list is seen after an hour at the latest, and a new municipality after ten minutes more.
  Each server keeps its own copies.
- `pnpm test:browser` needs `pnpm db:start`.
- A corrected name in Габрово or Македония changes an approved picture. The pictures show real places, and no
  people.
