# 0009. The site runs at Google Cloud, in Belgium

- **Date:** 2026-12-22
- **Decided by:** Ivaylo
- **Status:** accepted

## Situation

The new site needs a place for its programs, its database, its files and its letters. The roadmap asks for
the EU (D7) and allows us to lose at most five minutes of what families entered (6.3). A daily or hourly copy
is not enough for that. The database service has to be able to go back to any minute.

Prices were read from public pages on 22 December 2026, without VAT. All companies are compared for the same
amounts:

| Stage                    | Programs        | Database                 | Files  | Sent to visitors | Letters |
| ------------------------ | --------------- | ------------------------ | ------ | ---------------- | ------- |
| Staging, only for us     | 2 cores, 8 GB   | the smallest             | none   | none             | none    |
| Launch                   | 6 cores, 24 GB  | 2 cores, 8 GB, a standby | 200 GB | 1 TB             | 30,000  |
| Design targets (roadmap) | 24 cores, 96 GB | 8 cores, 32 GB, standby  | 20 TB  | 20 TB            | 480,000 |

Scaleway and Google are paid by use, so the last line counts 10 cores and 40 GB on average for them.

| Euro a month | Company            | Back to any minute | Staging | Launch | Design targets |
| ------------ | ------------------ | ------------------ | ------- | ------ | -------------- |
| OVHcloud     | French             | yes, 14 days back  | 100     | 270    | 2,600          |
| Scaleway     | French             | nothing found      | 30      | 270    | 2,100          |
| Exoscale     | Swiss, also Sofia  | yes                | 170     | 430    | 3,700          |
| Google Cloud | American, EU sites | yes, about 7 days  | 60      | 400    | 4,500          |

These are estimates to choose by, not offers. The last column can be wrong by a third.

The last column was counted with films. Since then Ivaylo decided to do without them for now (D14 in the
roadmap). With 8 TB of files, and 8 TB sent, Google's last amount falls to about 2,900.

## Decision

- **Google Cloud runs the site, in Belgium** (`europe-west1`): its programs as containers without servers of
  our own (Cloud Run), PostgreSQL (Cloud SQL), files (Cloud Storage). Copies of the database stay in the EU.
- **Everything is written in OpenTofu,** in `deploy/google`, and one command makes it
  ([docs/deploy.md](../deploy.md)).
- **No CDN for what members bring.** If pictures are slow for relatives overseas, Google's own goes in front of them.
  The scripts, styles and pictures of our own pages have it on the real site ([ADR 0077](0077-the-real-site.md)).
- **The daily encrypted copy goes to a second company** in the EU (6.3). It is chosen before the first real
  member.
- **Google sends no letters.** That company is chosen separately. Until then the test site sends from an ordinary mailbox ([ADR 0076](0076-worker-and-files-at-google.md)).

The test site is as small as it can be:

| Part                                            | Dollars a month |
| ----------------------------------------------- | --------------- |
| Database: a shared core, 10 GB, back to 7 days  | 10              |
| The site: sleeps while nobody visits            | 0 to 1          |
| Images of the programs, secrets, what they note | 1               |
| Together                                        | **about 12**    |

Google writes to whoever pays when a month costs half of 30, and again at 30, in the currency of the bill. It
does not switch anything off because of that. A worker that is awake adds about eleven cents an hour with its virus scanner, which is 80 in a month, so on the test site it sleeps ([ADR 0076](0076-worker-and-files-at-google.md)).

## Other options

- _OVHcloud._ What this document proposed first. French, goes back to any minute for 14 days and does not
  charge for traffic. Its programs run in Kubernetes, which is more to look after.
- _Scaleway for everything._ French, cheapest and as easy to run as Google. Its documents describe daily
  copies, snapshots and clones, and nothing about going back to any minute.
- _Exoscale._ The only one here with a data centre in Sofia. Whether its database service runs there is not
  written anywhere public, and it costs about half as much again as OVHcloud.
- _UpCloud (Finnish)._ Can go back to any minute and does not charge for traffic. Close to OVHcloud in price,
  with nothing that decides for it.
- _Hetzner (German)._ The cheapest servers, but no database service. Copies, repairs at night and security
  updates of the database would be ours.

## Consequences

- An American company holds data of Bulgarian families. The data stays in the EU, but American law can reach
  the company. The page "Лични данни" names Google before the first real member registers, and the lawyer sees
  the contract about data processing.
- Google charges for every gigabyte that visitors load. If films come back, this is counted again.
- The programs know nothing about Google. They need PostgreSQL, storage that understands S3, and a place that
  runs containers, so another company can take over. Only `deploy/google` would be written again.
- Cloud Run gives a program 10 seconds to finish instead of 30. An answer of the site never takes that long.
  What the worker does not finish it begins again.
- We decide again if Google can not pass the restore exercise of 6.3, or if the bill is twice this table.

## Sources

[OVHcloud prices](https://www.ovhcloud.com/en-ie/public-cloud/prices/),
[its database backups](https://docs.ovhcloud.com/en/guides/public-cloud/databases/backups) and
[how long it keeps them](https://docs.ovhcloud.com/en/guides/public-cloud/databases/postgresql-capabilities);
[Scaleway prices](https://www.scaleway.com/en/pricing/) and
[database documents](https://www.scaleway.com/en/docs/managed-databases-for-postgresql-and-mysql/concepts/);
[Exoscale prices](https://www.exoscale.com/pricing/);
[Google Cloud Run](https://cloud.google.com/run/pricing),
[Cloud SQL](https://cloud.google.com/sql/pricing) and
[Cloud Storage](https://cloud.google.com/storage/pricing);
[UpCloud restore guide](https://upcloud.com/docs/guides/restore-managed-database-point-in-time/);
[Bunny prices](https://bunny.net/pricing/).
