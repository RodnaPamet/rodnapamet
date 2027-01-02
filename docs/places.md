# The list of places

`packages/db/data/places.json` has the regions, municipalities and settlements of Bulgaria. Before each new
version it is brought into the database (`packages/db/src/places.ts`). Why it is made like this:
[ADR 0024](adr/0024-the-list-of-places.md).

|                | In the list | Comes from                                         |
| -------------- | ----------- | -------------------------------------------------- |
| Regions        | 28          | Statistical regions of the level NUTS 3            |
| Municipalities | 265         | Local administrative units                         |
| Settlements    | 5,257       | 5,256 of the register, and Каменар, merged in 2022 |

The state of 31 December 2025: 257 towns, 4,997 villages and 2 monasteries.

## Where it comes from

From the National Statistical Institute, on its page
[Files with spatial data](https://www.nsi.bg/nrnm/spatial-data-files):

| File                    | Holds                             | What of it goes into our list                  |
| ----------------------- | --------------------------------- | ---------------------------------------------- |
| `SU_BG_NSI_NM_2025_1`   | A point for each settlement       | Name, Latin name, kind, municipality and point |
| `SU_BG_NSI_LAU_2024_1`  | The borders of the municipalities | Their names. The borders only check the points |
| `SU_BG_NSI_NUTS_2024_1` | The statistical regions           | The names of the regions                       |

Their terms, from the description of each file: "Свободен достъп и ползване, при условие че се посочва
източникът на информацията – НСИ." So whoever shows the list names the source: Национален статистически
институт (НСИ).

The register EKATTE itself ([download as JSON](https://www.nsi.bg/nrnm/ekatte/zip/download?files_type=json)) is
there to compare with. Its terms do not allow a list made from it, so nothing of it goes into ours.

## Bringing it up to date

1. Download the newest version of the three map files and the register. Unpack the three `.gpkg` files and
   `ek_atte.json`, `ek_obst.json` and `ek_obl.json` into an empty folder.
2. Run `pnpm places <folder>`. It checks everything, shows what would change, and writes nothing.
3. If it says that a settlement left the register, look up the decision of the state and write into
   `tooling/places/src/ours.ts` what became of the place. The register names the decision.
4. Read the difference. Then run `pnpm places <folder> --write` and open a pull request with the new file.

The tool stops if:

- the map files and the register do not have the same regions, municipalities and settlements;
- a point lies outside the borders of its municipality, or outside Bulgaria;
- two settlements have the same number or code, or something else breaks a rule of
  `packages/domain/src/places/catalogue.ts`.

## Former names

`packages/db/data/place-names.json` has the names that places had, or have among neighbours. Why it is made like
this: [ADR 0025](adr/0025-the-names-of-places.md).

| Source                               | Terms                                                         | Names |
| ------------------------------------ | ------------------------------------------------------------- | ----- |
| [GeoNames](https://www.geonames.org) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)     | 5,603 |
| [Wikidata](https://www.wikidata.org) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 1,356 |

Whoever shows these names also names GeoNames, with a link, and says that we changed them. A page that shows
places belongs in the list of `apps/web/tests/credits.test.tsx`, which looks for these words.

To make a new one:

1. Unpack `BG.txt` of <https://download.geonames.org/export/dump/BG.zip> as `<folder>/geonames/places.txt`, and
   `BG.txt` of <https://download.geonames.org/export/dump/alternatenames/BG.zip> as
   `<folder>/geonames/names.txt`.
2. Ask Wikidata, for `official-names` and `other-names`:

       curl -G https://query.wikidata.org/sparql -H 'Accept: text/csv' \
         --data-urlencode query@tooling/places/queries/official-names.rq -o <folder>/wikidata/official-names.csv

3. Run `pnpm place-names <folder>`. It shows how many names come and go. With `--write` it writes the file.
4. Read the difference, and open a pull request. `packages/db/tests/places.test.ts` fails if a well-known
   former name no longer leads to its place.

A name that is wrong goes into `MISTAKES` in `tooling/places/src/names/ours.ts`.

## Places beyond today's borders

`packages/db/data/places-abroad.json` has the places in seven lands where Bulgarian families come from, and
`packages/db/data/place-names-abroad.json` their names. Why it is made like this:
[ADR 0026](adr/0026-places-abroad.md).

| Land               | Today in                                           | Places |
| ------------------ | -------------------------------------------------- | ------ |
| Македония          | Greece 2,062, North Macedonia 1,901 and Albania 58 | 4,021  |
| Източна Тракия     | Turkey                                             | 436    |
| Бесарабия          | Moldova 121 and Ukraine 104                        | 225    |
| Беломорска Тракия  | Greece                                             | 158    |
| Северна Добруджа   | Romania                                            | 123    |
| Западни покрайнини | Serbia                                             | 78     |
| Банат              | Romania 18 and Serbia 14                           | 32     |

They come from [Wikidata](https://www.wikidata.org)
([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)): every place in the areas of
`tooling/places/src/abroad/areas.ts` that the Bulgarian Wikipedia writes about. Eight points and the name
"Манастир" for Битоля come from GeoNames, which has to be named with them.

To make a new one:

1. Run `pnpm places-abroad <folder> --ask`. It writes the questions, 44 files that end in `.rq`.
2. Send them. Each takes up to a minute, and Wikidata refuses more than a few at the same time:

       for question in <folder>/*.rq; do
         curl https://query.wikidata.org/sparql -H 'Accept: text/csv' \
           --data-urlencode "query@$question" -o "${question%.rq}.csv"
       done

3. Run `pnpm places-abroad <folder>`. It checks everything and shows what comes, changes and goes. With
   `--write` it writes both files.
4. Read the difference, and open a pull request. A place that Wikidata no longer has stays in the list with its
   number, and the tool names it.

What Wikidata has wrong goes into `tooling/places/src/abroad/ours.ts`, with the reason beside it.

## The map

`apps/web/public/map` has the files of the map: tiles with land, borders, rivers and lakes, and a still picture for
every region and land. `still/parts.json` says which part of the country each picture shows, so that a page can
mark a place on it. Why it is made like this: [ADR 0028](adr/0028-our-own-map-files.md). To make them again,
after the list or the borders have changed:

1. Prepare the folder with the files of the institute as in [Bringing it up to date](#bringing-it-up-to-date).
2. Put five files of [Natural Earth](https://www.naturalearthdata.com) 5.1.2 into a folder `nature` in it. They
   are in the public domain:

       for name in admin_0_countries_deu lakes lakes_europe rivers_europe rivers_lake_centerlines; do
         curl https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_$name.geojson \
           --create-dirs -o <folder>/nature/ne_10m_$name.geojson
       done

3. Run `pnpm map-files <folder>`. It says how many files there will be, and how large. With `--write` it writes
   them. Look at a few of the pictures before you open a pull request.

Whoever shows the map names НСИ, GeoNames with a link and its licence, and says that we changed them. The site does
so below each picture and below the large map (`apps/web/src/places/MapOfWhole.tsx`).

The large map opens from the picture and gets its places from `GET /api/v1/place-points`:
[ADR 0029](adr/0029-the-large-map.md). A browser may keep that answer for an hour more.

## Where visitors see it

Every region (`/oblast/gabrovo`), every land (`/zemya/makedoniya`) and every municipality in them has a page
that lists its places. A new version of the list is seen after about an hour at the latest:
[ADR 0032](adr/0032-corrections-and-versions.md). A municipality's address is its Latin name, so a new name
in the list also moves its page.

Every place has a page of its own, `/grad/pomorie-3667` for a town and `/selo/kovachevitsa-2332` for all others.
The number finds it, so a corrected name does not lose anybody: the old address leads to the new one.
[ADR 0030](adr/0030-a-page-for-every-settlement.md) says why.

## Finding a place by its name

Whoever types a name on `/mesta` gets at most ten places, the most likely first, each with its municipality and
region. The box is `PlacePicker` in `apps/web/src/places`, and every form that asks for a place uses it. It asks
`GET /api/v1/places?typed=…`, and so will the apps.

It understands Cyrillic and Latin letters, the old spelling, former names, a mistake or two, `с.` and `гр.` in
front, and a municipality, a region or a land behind the name: `Изгрев, Бургас`. How it does that:
[ADR 0031](adr/0031-finding-a-place.md).

`packages/db/tests/golden/place-queries.txt` holds 380 searches with the place that has to come first. At least
95% of them must be right, otherwise `packages/db/tests/place-search.test.ts` fails and shows which are not.
Whoever hears of a search that failed adds it there first, and changes the rules afterwards. These four fail
today, and we know why:

| Typed        | Meant      | What happens                                                                     |
| ------------ | ---------- | -------------------------------------------------------------------------------- |
| `Башкьой`    | Жеравна    | Third, after two villages in Macedonia and Dobruja that had no other name        |
| `с. Жер`     | Жеравна    | Second, after Жернов, which is shorter                                           |
| `Девен`      | Девин      | Third, after Девене and Девенци, whose beginning is exactly what was typed       |
| `Сливинград` | Свиленград | Not found: with two pairs of letters changed it sounds like no name that we have |

`settlement_search` is the index of all names. The import works it out again before every deployment, from
the rules in `packages/domain/src/search`, so a better rule needs nothing but a deployment.

## What members correct

Members suggest corrections of the page of a place: its other names, its point, its history, and our Bulgarian name
of a place abroad. They do so on `/popravka#1847`, and the page of every place links there. The steward of the
place or somebody of the team decides on `/popravki`, where they also see the older versions of a page and can
bring one back.

The page of a place also says who looks after its archive, or that it could be the reader. The link leads to
`/pazitel#1847`, where a member applies and later sees what became of it. There a steward also takes their name off
the page, or steps down. The team decides on `/ekip/paziteli`.

A place that is missing altogether can be told of as well: a quarter, huts, a village that was left. A member does so
on `/lipsva-myasto`, where the search for a place leads, and later sees there what became of it. The team decides on
`/ekip/lipsvashti-mesta`. An accepted place gets a number from 30,000 on, the municipality of the place beside it, and
a page of its own, which appears within half an hour because the list of places is kept that long.

[ADR 0032](adr/0032-corrections-and-versions.md) says why it works as it does,
[ADR 0033](adr/0033-stewards.md) how somebody becomes a steward, and [ADR 0034](adr/0034-missing-places.md) how a missing
place gets a page.

| Table                 | Holds                                                                             |
| --------------------- | --------------------------------------------------------------------------------- |
| `correction`          | What a member suggested, with its source and what became of it                    |
| `settlement_version`  | The whole page as it was, for every page that has changed at least once           |
| `settlement_name`     | The names that count now. Those that members gave have the source `members`       |
| `settlement`          | The number of the version that counts now, the point, the history with its source |
| `missing_place`       | What a member told us of a place that is missing, and which place it became       |
| `role_grant`          | Who is a steward of which place, and the name that they show on its page          |
| `steward_application` | Who wants to become one, why, and what became of it                               |

The rules are in `packages/domain/src/places/corrections.ts`: what differs between two pages, whether a correction
still fits, and which parts of a page are wrong. `rewritePage()` in `packages/db/src/corrections.ts` is the only
code that changes a page after the lists have been read.

The lists are read again before every deployment. They leave alone what members have corrected.

## Compared with the list of the old app

The app of 2021 has 5,257 entries. They are compared by name, kind and municipality, because the app gave some
codes to more than one village:

    node tooling/places/src/app-list-cli.ts <Mesta.json>

| Entries | Result                                                                                              |
| ------- | --------------------------------------------------------------------------------------------------- |
| 5,248   | Clear                                                                                               |
| 8       | Four pairs of the same name, kind and municipality: Бов, Лакатник, Орешец and Вълчовци              |
| 1       | Стефан Стамболово in Полски Тръмбеш, named Градина by a decree of the president of 10 December 2025 |

What was recorded for one of the four pairs comes over without a place, and whoever made it chooses the right one
([ADR 0074](adr/0074-recordings-of-the-old-site.md)). Стефан Стамболово is found by its former name.
