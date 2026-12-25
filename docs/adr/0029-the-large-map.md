# 0029. The large map

- **Date:** 25 December 2026
- **Decided by:** session, step 4.3
- **Status:** accepted

## Situation

Every region, land and municipality has a page with a still picture of its map and a list of its places
([ADR 0027](0027-pages-that-list-the-places.md), [ADR 0028](0028-our-own-map-files.md)). Now a visitor should be
able to come closer, to see all 10,329 places that we know the position of, and to go from a place to the page of
its municipality. The page must stay as light as it is, and no other company may learn who looks where.

## Decision

- **MapLibre GL draws the map**, as the roadmap says. It is free software (BSD-3-Clause) and needs no account.
- **It comes only when somebody opens the map.** The library is larger than all other scripts of a page together:
  272 kB, and 145 kB more for the part that runs beside the page. Until then there is a button on the still
  picture. Whoever has no script, or a browser that cannot draw the map, still has the picture and the list.
- **The map opens over the whole screen**, in the same dialog as our other large windows. The page stays below
  it, closing leads back to the button, and a finger that scrolls the page never moves the map by mistake.
- **All places come at once**, from `GET /api/v1/place-points`: 191 kB. The library then groups them by itself, and
  moving the map asks for nothing but tiles. The answer is the same for everybody, so browsers may keep it for
  an hour.
- **Places that lie close together become one circle with their number.** Touching it leads closer. From zoom 10
  on every place stands alone.
- **The letters are drawn by the browser with the font of the site.** The usual way asks a server for ready
  pictures of all letters, which we would have to make and keep for each font.
- **The content policy stays as it was** ([ADR 0010](0010-content-policy.md)). The part that runs beside the page is a file on our
  own server like every other script, and the few rules of the library's stylesheet that we need are in our own.
- **North stays up.** Turning the map helps nobody to find a village, and is hard to undo.
- **The map has a budget of its own** in `budgets.json`: what it downloads, and how often one picture asks the
  graphics card to draw something. A test opens the page with the most places, goes from all lands at once down
  to the streets of a town, and compares. Another one lists every request and expects none to a stranger.

## Other options

- _The large map in the page, in the place of the picture._ On a phone a finger would then either scroll the page
  or move the map, and people get stuck.
- _Only the places in view, asked for anew each time._ That is less for the first look and more for the second. The
  number in a circle would also have to come from the server.
- _Leaflet with pictures as tiles._ It is smaller. But our tiles are drawings without colours, so that one file
  serves every region, and ten thousand points would each be a part of the page.
- _Roads and hills._ See [ADR 0028](0028-our-own-map-files.md) about OpenStreetMap. Hills would be several times larger than
  everything else on the map.

## Consequences

- The map cannot be used with a keyboard to pick a place, and a program that reads aloud cannot tell what is on
  it. That is why everything on it is in the lists of the page too, and it has to stay so.
- Layers for photos, recordings, books and families follow when there is something to show in them (phase 5
  and later). They get the same circles, and count towards the same budget.
- A new version of the library can change how much it downloads. Then the budget test fails, and somebody
  looks at it.
- The browser needs WebGL 2, which all current browsers have. Without it the window says that the
  map did not open, and where the list is.
