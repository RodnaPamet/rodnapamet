# 0009. The site runs at OVHcloud, letters and the second copy at Scaleway

- **Date:** 2026-12-22
- **Decided by:** waits for Ivaylo
- **Status:** proposed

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

## Decision

- **OVHcloud runs the site:** programs in its managed Kubernetes, managed PostgreSQL, object storage.
- **Scaleway sends the letters and keeps the daily encrypted copy.** Such a copy belongs with a second
  company in any case.
- **No CDN at the start.** OVHcloud does not charge for traffic. If pictures are slow for relatives overseas,
  Bunny (Slovenian, about 0.01 euro per GB) goes in front of them.
- **Everything is written in OpenTofu,** so that a new environment comes from one command.

What OVHcloud costs at the design targets: database 1,300, programs 450, the copy at Scaleway 290, files 280,
graph database 190, letters 120.

## Other options

- _Scaleway for everything._ Cheapest and the least to look after, because it runs containers without servers.
  Its documents describe daily copies, snapshots and clones, and nothing about going back to any minute.
- _Exoscale._ The only one here with a data centre in Sofia. Whether its database service runs there is not
  written anywhere public, and it costs about half as much again.
- _Google Cloud._ The easiest to run. An American company would hold data of Bulgarian families, and films are
  expensive: traffic is almost half of the last column.
- _UpCloud (Finnish)._ Can go back to any minute and does not charge for traffic. Close to OVHcloud in price,
  with nothing that decides for it.
- _Hetzner (German)._ The cheapest servers, but no database service. Copies, repairs at night and security
  updates of the database would be ours.

## Consequences

- Kubernetes is more to look after than containers without servers: its version has to be raised a few times
  a year.
- Two companies means two accounts and two bills.
- Still to be confirmed in the account before anything is ordered: which region offers all three services
  (Milan or Warsaw would be closest to Bulgaria), and that a restore creates a new database beside the old one.
- We decide again if OVHcloud can not pass the restore exercise of 6.3, or if the bill is twice this table.

## Sources

[OVHcloud prices](https://www.ovhcloud.com/en-ie/public-cloud/prices/),
[its database backups](https://docs.ovhcloud.com/en/guides/public-cloud/databases/backups) and
[how long it keeps them](https://docs.ovhcloud.com/en/guides/public-cloud/databases/postgresql-capabilities);
[Scaleway prices](https://www.scaleway.com/en/pricing/) and
[database documents](https://www.scaleway.com/en/docs/managed-databases-for-postgresql-and-mysql/concepts/);
[Exoscale prices](https://www.exoscale.com/pricing/);
[Google Cloud Run](https://cloud.google.com/run/pricing) and
[Cloud SQL](https://cloud.google.com/sql/pricing);
[UpCloud restore guide](https://upcloud.com/docs/guides/restore-managed-database-point-in-time/);
[Bunny prices](https://bunny.net/pricing/).
