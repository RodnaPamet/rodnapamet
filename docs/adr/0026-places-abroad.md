# 0026. Places beyond today's borders

- **Date:** 25 December 2026
- **Decided by:** session, step 4.2
- **Status:** accepted

## Situation

The grandparents of many Bulgarian families came as refugees from Кукуш, Лозенград or Енидже Вардар, and others
still live in Болград, Тараклия, Бешенов and Цариброд. Their villages lie in eight states today, many of
them under another name: Загоричани near Костур is called Βασιλειάδα.

The [list of places](0024-the-list-of-places.md) comes from the register of the Bulgarian state, which ends at
the border, and so do its codes, regions and municipalities.

## Decision

- **A place abroad belongs to a land and an area.** The lands are Македония, Беломорска Тракия, Източна Тракия,
  Северна Добруджа, Бесарабия, Банат and the Западни покрайнини. A land is where families say that they come
  from. It is no claim about a border: beside it always stands the state of today. The area is the municipality
  or district that the place belongs to now.
- **They are rows of the same tables.** A land takes the place of the region and an area that of the
  municipality, so an archive, a family tree and a search treat Охрид like Самоков. `area` got the state as a new
  column, and the database refuses a land in a state, a municipality of ours in a land, and the reverse.
- **The places are those that the Bulgarian Wikipedia writes about.** That is the best sign that a place matters
  to Bulgarian families, and its title is the name that they use. Points, kinds, areas and names come from
  Wikidata, which lets everybody use them for everything. No text of Wikipedia is in our list.
- **What we know better stands in one file.** `tooling/places/src/abroad/ours.ts` corrects single places, each
  with a reason: eight points and one name come from GeoNames.
- **A place abroad has two present names**: ours, and the one that its state uses today, in its own letters. A
  search finds it by both and answers with both. Names of former times follow the rules of [ADR 0025](0025-the-names-of-places.md).
- **The numbers from 10,000 to 29,999 are for this list.** What members and stewards add begins at 30,000. A
  number once given stays, also if Wikidata joins or loses an entry.

## Other options

- **A list of our own for each state.** The statistical offices of Greece, Turkey, Romania and the others have
  registers of their own, without a Bulgarian name in them. Somebody would have to find out by hand which of
  the places had Bulgarians, and what they called them.
- **The regions of former times** (вилает, санджак, каза) instead of today's. We found no open list that says
  which village belonged to which. Whoever travels there needs the district of today.
- **Only the state, without a land.** "Гърция" would then stand under Лерин and under Дедеагач, and nobody would
  find the villages of Thrace together.

## Consequences

- The list has 5,073 places in 231 areas, nearly as many as Bulgaria itself, and 8,664 names beside the ones that
  we use. 332 of them are no settlements of their own any more. For 64 we know no name of their state.
- **It is not complete.** Left out are Приднестровие and Таврия, where many Bulgarians live, and Albanian places
  beside Голо бърдо and Мала Преспа. Of the lands ceded in 1919 it has Цариброд and Босилеград, but not the
  villages that were taken from the districts of Трън and Кула, because we found no open list of them.
- **Membership of former times is open.** Which околия and окръг a village belonged to in 1934 is in the
  register, whose terms allow no list made from it. No other open source was found.
- A name chosen by a rule can be wrong. `packages/db/tests/known-abroad.ts` holds well-known names that a new list
  must not lose, and stewards correct the others from step 4.6 on.
