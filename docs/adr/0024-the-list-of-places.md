# 0024. The list of places

- **Date:** 24 December 2026
- **Decided by:** session, step 4.1
- **Status:** accepted

## Situation

Every town and village gets its own archive, so everything that people add will point to a place. The list
inside the old phone app has 5,257 entries, but it gives some codes to more than one village, so nothing can
point to a place in it for certain. The state keeps a register, EKATTE, with a code of five digits. A code goes
when a village stops being one, and places without a code matter to families as well: quarters, huts, villages
under a reservoir.

## Decision

- **Our own number.** Each settlement has a short number of ours, which is given once and never means another
  place. The EKATTE code is an extra that a settlement may have. The import finds a settlement by its code and
  keeps its number.
- **Names, membership and points come from the map files of the National Statistical Institute.** They may be
  used freely if the source is named, so the list and `docs/provenance.md` name it, and so must every page that
  shows them. The register itself has narrower terms. We compare with it and take nothing from it.
- **What we add stands apart, with its reason.** `tooling/places/src/ours.ts` holds the corrections of the
  official files and the settlements that left the register.
- **The import refuses rather than guesses.** It stops if map and register differ, if a point lies outside its
  municipality, or if a settlement is gone and nobody has written down what became of it.
- **A settlement is never deleted.** It becomes merged, abandoned or flooded, and keeps its page and archive.
  The database has no right to delete one, for the site or for our own programs.
- **The list is a file in this repository**, one place on each line, so that a change of the register is read
  like a change of the code. `packages/db/scripts/set-up.ts` brings it into the database before each new version.
  It writes only what differs, and refuses a list that has lost a settlement or changed its number.
- **Places that only we know live only in the database.** Quarters, huts and vanished villages will come from
  members and stewards (step 4.6). They have no EKATTE code and get numbers from 30,000 on
  (10,000 until [ADR 0026](0026-places-abroad.md)), which the file may not use, so a new village of the state never takes the number of one of theirs.
- **Regions and municipalities keep the codes of the state** (`GAB`, `GAB05`), because those are stable and the
  region is part of the code of its municipality.
- **Whoever visits the site may read the list.** It says nothing about people. The test that shuts every table
  names these two as the only exceptions.

## Other options

- **EKATTE as the key.** The village of Kamenar lost its code in 2022, and huts never had one.
- **OpenStreetMap as the source.** It would bring its share-alike terms into our database, and it is not needed:
  the state gives a point for every settlement.
- **Import in the site itself, through a page for admins.** Nobody would review such a change, and each copy of
  the site could have its own list.
- **Resorts and quarters now.** The register has resorts and holiday villages in a separate list with narrower
  terms and no points.

## Consequences

- Once a year somebody runs `pnpm places` on the new files. `docs/places.md` tells how.
- The points are those of the settlement, about one metre exact, and not those of its municipality. The borders
  are used in the import and are not kept. Step 4.3 needs them again for the map.
- A list with a fault stops a deployment before the new version starts. The version that runs is not touched.
