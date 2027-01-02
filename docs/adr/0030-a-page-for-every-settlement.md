# 0030. A page for every settlement

- **Date:** 25 December 2026
- **Decided by:** session, step 4.4
- **Status:** accepted; how long a page is used was changed by [ADR 0032](0032-corrections-and-versions.md)

## Situation

The list has 10,330 places, and each gets an archive of its own. Its address will be printed on cards, sent to
cousins and found by search engines. So it has to stay the same for decades, although names are corrected and
places are joined.

Almost all of these archives are still empty. Photos, stories, recordings and crests come in later steps. What we
have is the point on the map, the names and what lies nearby.

## Decision

- **The number at the end of an address finds the page**, and the name before it is for people. Our numbers never
  change and are never given again ([ADR 0024](0024-the-list-of-places.md)). `/selo/kovachevitsa-2332` stays right when
  the spelling is corrected, and a short `/selo/2332` leads there too. The large map uses the short ones.
- **Every other address of the same place leads on to the right one**, with status 308, so that search engines
  forget the old one. Browsers are asked not to keep that answer, because a name that is put back would lead
  them round in circles.
- **A town stands below `/grad`, everything else below `/selo`.** Monasteries, hamlets and huts would each need an
  address in two languages for a handful of pages. The page itself says what the place is.
- **A place that became part of another one leads to that one.** Its own names stay in the list.
- **The page shows what there is and asks for the rest.** A part without content is an invitation that says what
  is missing. Crests and recordings have none yet, because nobody could send them.
- **Names stand in the order in which they tell a story:** the former Bulgarian ones, those of the locals, that of
  today, and then those in other languages. A name of today that another language writes as we do is left out.
  In front of a name from North Macedonia stands where it is used, not what the language is called.
- **The six closest places are linked**, also across a border. The distance is as the crow flies.
- **The mark on the map is a part of the page.** The picture is the one of the region or the land, so
  35 pictures serve all pages. `still/parts.json` says which part of the country each of them shows.
- **Such a page is made on its first visit** and kept in memory, like those that
  [list the places](0027-pages-that-list-the-places.md). The most that all pages may take there is 50 MB. Since it
  shows the archive of the place, it is made anew after a minute
  ([ADR 0066](0066-the-archive-of-a-settlement.md)).
- **Numbers about families go through `publicTotal()`.** It gives none unless at least ten deceased people
  stand behind it, from the trees of at least three verified owners who have not joined them with each other. It
  rounds down. `countedOn()` gives the first day of the quarter, from which all such numbers are, so that
  nobody sees who was added yesterday. No page has such a number before there are trees.

## Other options

- _Only the name in the address, with the municipality for the 527 names that repeat._ It reads better, until a name is
  corrected or a border moves.
- _The number of the state (ЕКАТТЕ) in the address._ Places beyond the border have none, and neither has a village
  that is gone.
- _All pages at once when the site is built._ The image has no database, and a corrected name would need a new version.
- _Hiding the pages of empty places._ They are the reason why somebody sends the first photo.

## Consequences

- The list for search engines has every page in both languages, 21,740 addresses. It may have 50,000.
- The page of a municipality now has a link for each place, which makes the largest one 10 kB.
- The lists hold a corrected name after an hour at the latest, the addresses after ten minutes, and the page of a
  settlement shows it as soon as what the server keeps of the lists is renewed, after twenty minutes at the latest.
- The approved pictures of `settlement` and `town` show Ковачевица and Поморие, and change when the list says
  something new about them.
