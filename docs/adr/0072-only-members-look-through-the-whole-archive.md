# 0072. Only members look through the whole archive

- **Date:** 2 January 2027
- **Decided by:** Ivaylo, 2 January 2027 (decision D12 of the roadmap)
- **Status:** accepted

## Situation

The roadmap had left open who may browse the archive. Steps 5.8 and 5.10 were built with "everybody" as their
answer. The sitemap of the old site says something else: visitors get one recording by chance, and only members
look through the recordings by region and municipality. Asked again with both ways described, Ivaylo chose the
second: "Only members browse everything".

## Decision

- **Searching the whole archive, its lists and its numbers by area, year and kind are for members.** Our server
  refuses everybody else, so this does not depend on what a page shows. A profile is free and needs no approval.
- **Visitors see what a settlement has,** on its page: how much there is from each decade and some of it, as before
  ([ADR 0066](0066-the-archive-of-a-settlement.md)). They see the page of each item that they open from there or
  that somebody sends them ([ADR 0047](0047-the-page-of-an-item.md)), and one recording that chance has chosen.
- **The page "Архивът" stays the same address for both.** A visitor reads there why it asks for a profile, and how
  to get to a settlement without one. Whoever signs in from there comes back to what they wanted to look for, also
  when it came with the address.
- **The pages of items stay out of search engines.** They ask not to be listed, and the list that we give to search
  engines does not name them. Otherwise a search engine would be the search of the archive for everybody.
- **The entries of the search hold what they held before:** only what everybody may read ([ADR
  0065](0065-the-search-of-the-archive.md)). Members find more easily. They do not see more.

## Rejected

- **Everybody searches and looks through everything.** It brings more visitors, and a grandchild in Canada finds
  the village without a profile. It was our proposal.
- **Nobody sees an item without a profile.** Then a link that somebody sends to their family would lead to a door.
- **Visitors see the first page of what is found.** It looks generous and is a tease, and with enough questions it
  gives everything anyway.

## Consequences

- Whoever copies the archive needs an account, and each account may ask 120 times a minute. That makes it slower
  and leaves a name. It does not make it impossible: the pages of settlements lead to some items of each decade.
- The speed of the search is measured every night as a member. `pnpm speed` opens a session in the throwaway
  database for that. The first night with items in that database found a list of twenty too slow (168 ms, allowed are
  100): the names and texts of each item were read one item after another. Now they are read for the whole list at
  once, and only as far as they are needed to show where the words stand.
- A village page leads to "Архивът" for everything that it does not show itself. For visitors that link ends at the
  invitation.
- Should this change one day, it is two lines in the routes and the part of the page for visitors. The pages of
  items could then be given to search engines too.
