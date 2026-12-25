# 0025. The names of places

- **Date:** 25 December 2026
- **Decided by:** session, step 4.2
- **Status:** accepted

## Situation

A birth certificate says "Горна Джумая", a grandmother says "Кеманлар", a Turkish document says "Eski Cuma". The
places are Благоевград, Исперих and Търговище. Thousands of settlements were renamed, most of them in 1906 and
1934, and whoever looks for the village of their family often has only the old name.

No open list of these renamings exists. The register of the state has the history of each settlement, but its
terms allow no list made from it. The Bulgarian Wikipedia has much of it in running text, under terms that would
also bind our own list.

## Decision

- **Names are rows of their own**, with their language, kind and years as far as these are known, and the source.
  The present name is one of them. The kinds are, in the order in which a search prefers them:

  | Kind       | Means                                                        |
  | ---------- | ------------------------------------------------------------ |
  | `present`  | The official name of today                                   |
  | `former`   | A name that it had, or by which older lists and maps know it |
  | `local`    | What the people there say. Stewards will add these           |
  | `foreign`  | What Turks, Greeks and Romanians call it                     |
  | `spelling` | Another way to write one of the others                       |

- **The names come from GeoNames and Wikidata.** GeoNames holds what American map makers copied from old maps, and
  Wikidata the official names with some years. Both may be used and passed on. GeoNames asks to be named, so every
  page that shows these names says so.
- **We write the names of GeoNames in Cyrillic.** Its spelling follows fixed rules that can be turned round. A
  name that does not follow them is left out.
- **What only one unsure source says must fit something else.** Wikidata lists under a village also the Turkish
  names of its district and of villages with the same name. For a village a Turkish name counts if it is marked
  as that of the village itself or resembles a former name. For 68 towns the session chose the right one, and
  `tooling/places/src/names/ours.ts` holds the choice. Somebody who knows Turkish has yet to read it.
- **No years before 1878.** The sources give the year in which a village is first mentioned as the beginning of
  its name.
- **A search goes by sound.** Each name is kept with its sound in plain Latin letters, and what somebody writes is
  read in the same way, in each language that uses its letters. So "Кеманларъ", "Kemanlar" and "Кеманлар" are one
  name, and nobody needs to know how it was spelled.
- **An answer says by which name it was found**, with kind, language and years, because "Монтана" alone confuses
  somebody who asked for "Фердинанд".
- **A name can go.** Unlike a settlement nothing points to it, so the import takes out what the list no longer
  has.

## Other options

- **The register's own history of names.** It would be complete and exact. It needs the consent of the National
  Statistical Institute, which Ivaylo could ask for.
- **Names as notes of the settlement.** They could not be searched, and could have neither years nor a source.
- **Only official former names.** Too few of them are marked as such, and people ask for the others as well.

## Consequences

- The list has 6,959 names beside the present ones, for 3,590 of the 5,257 settlements. Only 122 have a year.
- There are mistakes in it that no rule finds. Stewards correct them from step 4.6 on, and
  `packages/db/tests/renamed-places.ts` holds well-known renamings that a new list must not lose.
- Villages that were merged into others before 2022 are not in the list of places, so their names lead nowhere yet.
- A better rule for sounds is used at the next deployment, because the import works out every sound again.
