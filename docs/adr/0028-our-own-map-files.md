# 0028. Our own map files

- **Date:** 25 December 2026
- **Decided by:** session, step 4.3
- **Status:** accepted

## Situation

Every region, land and municipality has a page that lists its places ([ADR 0027](0027-pages-that-list-the-places.md)).
A visitor also wants to see where they lie: first at a glance, and then closer. The roadmap asks for a large map
with our own files, so that no other company learns who looks at which village, and nobody sends us a bill for
each view.

The list of places has points, but the borders, rivers and coasts are not in it.

## Decision

- **We make the files of the map ourselves**, with `pnpm map-files`, and keep them in the repository
  (`apps/web/public/map`). There are 184 tiles for the zooms 4 to 8, half a megabyte together, and one still
  picture for each region and land. The tool makes the same files from the same sources each time.
- **The borders of regions and municipalities come from the statistics institute**, like the list. What lies
  around Bulgaria, and the rivers and lakes, come from [Natural Earth](https://www.naturalearthdata.com). Both
  may be used here: [provenance.md](../provenance.md).
- **Borders are cut into pieces before they are made simpler.** Each piece between two municipalities is
  simplified once and used by both, so there are no gaps and no overlaps, at any zoom.
- **The places are not in the tiles.** They will come from the database, like the lists on the page. A new or
  corrected place needs no new tiles.
- **A page starts with the still picture.** It is a drawing of 2 to 14 kB, it needs no script, and it is there for
  whoever only wants to read. The large map will come in its place when somebody opens it.
- **The site and the tool share one file with the colours, the frame and the zooms**
  (`packages/ui/src/map/look.ts`), so that the picture and the large map look the same.
- **Below each picture stands whose data it shows**, with links, as the licences ask.
- **Tiles without anything in them are written too.** Then a missing file always means a mistake, and the browser
  asks for nothing that is not there.

## Other options

- _Tiles from a company._ It would learn what our visitors look at, and most ask for money by the view.
- _OpenStreetMap._ It has every road. Its licence asks that a database made from it is shared under the same
  terms, and our list of places has other sources and other terms. For finding a village by its neighbours,
  rivers and borders no roads are needed. It can be decided again when somebody misses them.
- _One file with all tiles (PMTiles)._ That is good for a whole world. Ours are 184 small files, which every
  server and every cache can handle without a further package.
- _The still picture as a photograph of the large map._ It would need a real browser to make, and be larger.

## Consequences

- Closer than zoom 8 the map draws the tiles of zoom 8 larger. The borders are exact enough for that; the rivers,
  which Natural Earth drew for a view from far above, are not, so the large map has to fade them out there.
- The pictures show the places as points. When the list changes, `pnpm map-files <folder> --write` has to run
  again ([places.md](../places.md)).
- The files keep their names, so a browser may show an old one for up to a week.
- Tiles are stored compressed and sent with that label. An address of a tile that does not exist gets our page
  "not found" with the same label, which a browser cannot read. Nothing on the site links to one.
