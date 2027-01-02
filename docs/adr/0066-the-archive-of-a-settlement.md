# 0066. What the page of a settlement shows of its archive

- **Date:** 2 January 2027
- **Decided by:** session, step 5.8
- **Status:** accepted

## Situation

The roadmap wants the archive of each settlement as a timeline on its page. Most villages will have nothing or a
few items for years, some towns will have thousands. A page of a settlement was kept for ten minutes, and after
that the next visitor still got the old one, up to an hour after it was made (ADR 0032). That is fine for a
corrected name, but not for the title of a photograph that somebody asked us to take down.

## Decision

- **The items stand in the order of time, by decades.** They come from the table of the search (ADR 0065), so the
  page shows and counts only what everybody can read, and each item is read again as it is now before it is shown.
- **An item has one place in time.** If its date names one decade or two, it stands in the first, and with three in
  the middle one. What can only be dated to a longer time, such as a century, comes last together with what has no
  date, because in any decade it would look like more than we know.
- **Up to eight items are shown all together, as one list of cards.** With more, each decade shows four, and a link
  opens the search with this place and these years. Another link opens everything from there.
- **An empty archive says what it said before:** nothing is here yet, and one photograph is enough to begin.
- **Such a page is good for a minute, like the page of an item** (ADR 0047). After that it is made anew before
  anybody sees it, and no cache between us and the visitor keeps it. So a title that was taken down is gone from
  the page of its village after a minute, and from its own page at once.

## Rejected

- **The browser asks for the items, as on the page of the search.** Then the page could be kept for long. But what
  a village has would be missing for search engines and for everybody without JavaScript, and on these pages that
  is what people come for.
- **To make the pages of its settlements anew when an item changes.** Each of our servers keeps its own pages, so
  every one of them would have to be told, and one that was missed would show the title for an hour.
- **To ask the database on every visit, as for the page of an item.** What a page of a village shows of an item is
  its title, a small picture and its time. The picture comes from our server, which does ask every time, so for the
  rest a minute is enough.
- **All items of a place on its page, with years along a line.** A town with thousands of items would never finish
  loading, and on a telephone a line with years leaves no space for the pictures.

## Consequences

- When the database is away for longer than a minute, the pages of settlements fail as well. Until now they stayed
  for an hour.
- A town with a hundred thousand items takes the database about 0.4 seconds, one with a few hundred about two
  thousandths of a second. At most once in a minute somebody waits for that.
- Whoever brings something sees it on the page of their village at most a minute after our worker has written it
  into the search.
