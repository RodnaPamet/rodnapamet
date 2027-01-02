# 0067. Looking around in the archive begins with what is there

- **Date:** 2 January 2027
- **Decided by:** session, step 5.8
- **Status:** accepted; since [ADR 0072](0072-only-members-look-through-the-whole-archive.md) only members look around

## Situation

Whoever searches has to know a word. Many people do not: they want to see what there is from their region, or from
the years when their grandparents were young. The roadmap asks for browsing by region, decade and collection, and
says that totals never include hidden items.

## Decision

- **Below the fields of the search stand three lists that open**: by place (the regions, and the lands beyond
  today's borders), by decade, and by collection. The collections are the kinds of items and the three forms of
  interviews. Each entry is a link to the same page with that choice made. So there is one list of results, one
  address for each choice, and nothing new that could show a hidden item.
- **The numbers come from the table of the search** ([ADR 0065](0065-the-search-of-the-archive.md)). It holds only
  what everybody can read, and an item leaves it in the same moment in which it is no longer published. A hidden
  item is in none of the numbers.
- **We count to a thousand** and say "над 1000" after that. With two million items the numbers of all entries
  together take about 0.4 seconds.
- **The answer is kept for a minute** on each server. So a number can be a minute old. What stands behind the link
  is always read again.
- **The numbers are asked for when the first list is opened.** Most visitors type a word, and the page stays as
  small for them as it was.
- **What has nothing is left out.** Without an answer from our server all entries stand there, without numbers.
- **The page of a region, a municipality or a land leads to its part of the search.** If nothing is there yet, the
  search says so and invites whoever looks to bring the first memory.

## Rejected

- **A page for each region, decade and collection.** About a hundred more pages with a list each, which would say
  the same as the search with one choice made.
- **Numbers in a table that grows with each item.** They have to be right when something is hidden, and each item
  that is published would wait for the one before it.
- **Municipalities in the list.** There are 265 in Bulgaria. They stand on the page of their region, and the
  search finds them by name.

## Consequences

- A new kind of item or a new form of interview appears in the list by itself. It needs its name in `messages/`.
- When most entries say "над 1000", the numbers help less than they do in the first years. Then the list can name
  other things, such as what came in this week.
