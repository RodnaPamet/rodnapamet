# What the archive needs as it grows

What a thousand items take up and cost, so that nobody is surprised by a bill. Step 12.1 of the
[roadmap](roadmap/ROADMAP.md) adds how many visitors the servers can take.

Measured on 2 January 2027 by our own programs on one computer. The test site has no storage for files yet
([ADR 0009](adr/0009-hosting.md)). Once it has, the same is read off there, together with the first bill.

## A thousand items

| A thousand of these                      | Brought | Made by us | Together | Dollars a month |
| ---------------------------------------- | ------- | ---------- | -------- | --------------- |
| Photographs                              | 5.0 GB  | 0.6 GB     | 5.6 GB   | 0.11            |
| Recordings of an hour, made with a phone | 58 GB   | 43 GB      | 101 GB   | 1.90            |
| Books of 300 pages                       | 78 GB   | 200 GB     | 278 GB   | 5.20            |

GB here is a thousand million bytes, and Google counts in units of 1.07 GB.

- **Photographs.** 36 old photographs from the years before 1950, scanned or photographed by different people,
  which the Internet Archive shows to everybody. What was brought had 5.0 MB on average, and half of them less than
  2.8 MB. The three copies for our pages had 0.02, 0.11 and 0.49 MB. The largest three together had 2.1 MB. None of
  the photographs was kept.
- **Recordings.** Calculated. Our copy has 96,000 bits a second. A phone is taken to write 128,000. An hour from a
  studio, without compression, takes 635 MB instead of 58.
- **Books.** One book of 300 pages, made for this purpose ([ADR 0045](adr/0045-the-pages-of-a-book.md)). Three
  pictures are drawn of each page.

What is written about an item, and the text of its pages, stands in the database and is small beside the files:
about 1 GB for the search of a million items ([ADR 0065](adr/0065-the-search-of-the-archive.md)).

## What Google asks

Read on 2 January 2027 from [Google's list](https://cloud.google.com/storage/pricing), without VAT:

| For                                          | Dollars |
| -------------------------------------------- | ------- |
| Keeping 1.07 GB for a month                  | 0.02    |
| Writing a thousand files                     | 0.005   |
| Reading a thousand files                     | 0.0004  |
| Sending 1.07 GB to visitors, the first 10 TB | 0.12    |

The list shows one price for keeping files, and not for which of its places. We take it for Belgium too. The first
bill tells.

- **Writing** costs something only for books: a thousand of them are 900,000 pictures, 4.50 dollars once.
- **Visitors** cost more than keeping. A thousand people who each look at ten photographs as large as they get are
  sent 6 GB, which is 0.70 dollars. A thousand who listen to an hour are sent 43 GB, which is 4.80 dollars.

## Two million items

The roadmap is made for two million items. If 90 of 100 are photographs, 6 are documents of three pages, 3 are
recordings of an hour and one is a book:

| Two million items | TB     | Dollars a month |
| ----------------- | ------ | --------------- |
| Photographs       | 10     | 190             |
| Documents         | 2      | 40              |
| Recordings        | 6      | 110             |
| Books             | 6      | 100             |
| Together          | **24** | **440**         |

[ADR 0009](adr/0009-hosting.md) counted 8 TB when it chose Google, which are 150 dollars. So at that size the files
cost about 300 dollars a month more than was thought, of some 2,900 euro for everything.

## What the real site costs

`deploy/google` makes it in this size. The prices are from Google's lists for
[databases](https://cloud.google.com/sql/pricing), [programs](https://cloud.google.com/run/pricing) and
[the front door](https://cloud.google.com/load-balancing/pricing), read on the same day. The first of them shows the
price for America only.

| Part                                                                    | Dollars a month |
| ----------------------------------------------------------------------- | --------------- |
| Database: 2 cores, 8 GB, 50 GB for the tables, and a second one waiting | 220             |
| The site: two of them awake, each with one core and 2 GB                | 40              |
| The worker and the virus scanner: 3 cores and 7 GB together             | 110             |
| The front door                                                          | 20              |
| **Together before the first visitor**                                   | **390**         |
| A terabyte that visitors load                                           | 120             |
| 200 GB of files                                                         | 4               |
| **Together at the opening**                                             | **510**         |

The front door takes another 8 dollars for each terabyte that it passes on.
[ADR 0009](adr/0009-hosting.md) counted 400 euro for the opening. What it costs to answer visitors comes on top: an
hour in which a site is busy all the time costs ten cents.

Google writes when a month has cost half of 500, 80 and 100 of 100. So the first letter comes every month. The last
one says that more people come than at the opening, or that something is wrong.

**How many can come.** A site answers 40 requests at the same time, and Google starts up to ten. Each of them, and the
worker, holds at most 20 connections to the database, which admits
[400](https://docs.cloud.google.com/sql/docs/postgres/flags) in this size. Whether ten times the visitors of an
ordinary day fit in, the hardening of phase 6 tries out. It has to enlarge the database of the test site for that: the
smallest admits 25.

## What follows

- **Nothing has to be done now.** A member may bring 20 GB ([ADR 0014](adr/0014-age-and-allowances.md)). That costs
  us less than half a dollar a month.
- **Books are where one could save.** What a book of pictures takes is mostly what we draw. If there are many, the
  largest copy of a page can be drawn when somebody first asks for it.
- **Originals can go to a cheaper place.** Hardly anybody reads them once the copies are there. Google asks half as
  much for files that are read less than once a month, and then also for each reading. For 10 TB
  that saves some 90 dollars a month.
- **The copy with a second company** ([ADR 0081](adr/0081-a-copy-with-a-second-company.md)) comes on top, for about the
  same size. Scaleway asks [1.2 cents](https://www.scaleway.com/en/pricing/storage/) a month for each GB, and a quarter
  of a cent for originals that have been there for 90 days. That is some 140 euro for 24 TB, of which 16 are originals.
  Google asks up to 12 cents once for each GB that leaves it. The copier remembers the
  name of every file while it compares, [about 1 GB for a million](https://rclone.org/docs/#fast-list). It has
  4 GB, and Google gives one program 32 at most.
- **Google keeps what is deleted for seven days more** and counts it, unless it is told not to
  ([its page](https://docs.cloud.google.com/storage/docs/soft-delete)). For us this is no question of money: whoever
  takes something back is told that it is gone. So `deploy/google/files.tf` switches it off.
- **The worker needs time.** A book of 300 pages keeps one of its hands busy for about 15 minutes, and a
  thousand of them for ten days.
