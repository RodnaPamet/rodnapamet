# Automatic checks

Every pull request and every commit on `main` runs `.github/workflows/ci.yml`. On your own computer,
`pnpm check` runs the same checks, except those marked "GitHub only" and four that take longer and have
commands of their own: `pnpm test:browser`, `pnpm test:leaks`, `pnpm test:mutation` and `pnpm images:try`.

| Job                                             | What it stops                                                                                                                                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Format, lint, types, ratchets, build            | Unformatted or unsafe code, a forbidden import between layers, a broken rule from section 6 of the roadmap, a site that does not build                                                           |
| Tests and coverage                              | A failing test, coverage below `coverage-floors.json`, or an answer that shows or changes something of somebody else. See [visibility.md](visibility.md#the-leak-crawler)                        |
| Look, accessibility and size in real browsers   | A page that no longer looks as approved, an obstacle for people with disabilities, a page that downloads too much. See [browser-tests.md](browser-tests.md)                                      |
| Tests notice mistakes                           | Tests that prove too little. [Stryker](https://stryker-mutator.io) plants several hundred small mistakes in `packages/domain`, one at a time, and at least 90% of them must make a test fail     |
| Both images work together                       | A site that works here but not on a server: a file missing from an image, a program that cannot start with the rights it has there, a database that cannot be set up. See [deploy.md](deploy.md) |
| New dependencies (GitHub only)                  | A new package with a known vulnerability, with a licence outside `.github/dependency-review.yml`, from elsewhere than npm, or younger than two days. See [dependencies.md](dependencies.md)      |
| Security analysis (GitHub only)                 | A new unsafe pattern that CodeQL finds in the code or in these workflows                                                                                                                         |
| Actions are what their label says (GitHub only) | A pinned action whose commit is not the version written beside it                                                                                                                                |
| Changed limits need approval (GitHub only)      | A change to a floor, baseline, approved image, budget, time limit or allowed licence that Ivaylo has not approved                                                                                |
| **required**                                    | A merge while any job above failed, was cancelled or did not run                                                                                                                                 |

`pnpm lint` runs as two programs side by side, `packages/` and everything else. ESLint asks TypeScript
about every file, and for that it keeps the types of each workspace that it has seen in memory. Two
workers of one run each saw all of them, and one day that was more than they may have.

## Every night

Some things vary from one computer to the next, or go wrong without a change to the code. They would
make pull requests red by accident, so `.github/workflows/nightly.yml` looks after them on `main`.

- **Speed with 100,000 members.** `pnpm db:fill` fills a database to the size the site is planned for.
  `pnpm speed` then sends as many visits as 1,000 people online would cause, and compares how long 95 of
  100 answers take with the limits in `speed.json`. What only members may ask is asked as a member of that
  database. It measures five times and takes the middle. The run
  turns red when the same page was too slow two nights in a row. One bad night can be the fault of a
  busy computer. GitHub also gives us a different computer every night, so the limits leave room. The
  timing on fixed hardware comes with the staging server.
- **Every page, 50 a second.** `pnpm crawl` reads the list of pages that the site gives to search engines,
  more than 20,000, and visits each. A page must be there and name its own address, and the site must keep
  up. That takes about seven minutes, and needs `pnpm db:start` and `pnpm build`. To visit the test site instead:
  `SITE=<its address> STAGING_PASSWORD=<its password> node tooling/nightly/src/crawl-cli.ts`.
- **First sight on a slow phone line.** `pnpm phone-line` builds the site and visits each type of page three
  times as a phone would on slow 4G. The largest part of the page must be there within 2.5 seconds. A film
  and photographs that weigh as much as ours come from this computer, because the real ones are on a
  server that is not ours to burden. Afterwards, run `pnpm build` again: the site it leaves behind looks for
  its photographs in the wrong place. The pages that list places need the database of `pnpm db:start`, and
  a page that only says that something is broken counts as a fault, however soon it appears. Each page takes
  about 20 seconds, so two computers of GitHub share them: `pnpm phone-line --shard=1/2` measures the first half.
- **Security holes and ended exceptions.** `pnpm watch-problems` asks which packages in the lock file have
  become known as insecure, and which exceptions from the ratchets have ended. Each gets an issue with 14
  days to fix it. After that the run is red until it is done, and then the issue closes by itself. If
  an advisory does not concern us, add it to `auditConfig.ignoreGhsas` in `pnpm-workspace.yaml` with the
  reason.

Each also gets a planted fault: a site that answers a little too slowly, a page that is not there, a home page whose first picture
is missing, and a package with known holes. The run fails if that goes unnoticed. To see it at any time, start "Nightly" under
[Actions](https://github.com/RodnaPamet/rodnapamet/actions). GitHub stops nightly runs after 60 days
without a commit.

## After every merge

`.github/workflows/staging.yml` brings `main` to the test site and asks it for its version
([deploy.md](deploy.md)). It does nothing as long as the variable `STAGING` is missing, which says where that
site is.

Nothing reaches the real site by itself. `.github/workflows/production.yml` brings it what the test site shows when
somebody presses a button, and goes back the same way ([deploy.md](deploy.md#the-real-site)). Its variable is
`PRODUCTION`.

## Settings only an owner can make

These cannot be set from code. Until they are, the checks run but do not block a merge.

1. **Make the checks compulsory.** Open
   [Rules, new branch ruleset](https://github.com/RodnaPamet/rodnapamet/settings/rules/new?target=branch).
   Name it `main`, set enforcement to "Active", and add the default branch as target. Tick:
   - Restrict deletions
   - Require a pull request before merging
   - Require status checks to pass, with "Require branches to be up to date", and add the check `required`
   - Block force pushes
2. **Approve changed limits.** Open
   [Environments](https://github.com/RodnaPamet/rodnapamet/settings/environments), create
   `guarded-changes`, tick "Required reviewers" and add yourself.
3. **Scan for secrets.** Open
   [Advanced Security](https://github.com/RodnaPamet/rodnapamet/settings/security_analysis) and enable
   "Private vulnerability reporting", "Dependabot alerts", "Secret Protection" and "Push protection".
   "Dependency graph" is on since 21 December 2026; without it the job "New dependencies" fails.
4. **Workflows of strangers.** Open
   [Actions, general](https://github.com/RodnaPamet/rodnapamet/settings/actions), choose "Require
   approval for all external contributors" and "Read repository contents" for the workflow token.

5. **Agree before the real site changes.** As in 2, with an environment of the name `production`. It is needed once
   there is a real site.

## Adding a job

Add it to `ci.yml` and to the `needs` list of `required`; rule R19 fails if you forget. Pin actions by
commit with the version in a comment, and images by digest. If a job may be skipped, write the reason into
`.github/scripts/check-required.sh` and a test for it.

## Proof that each gate fails

A gate that has never failed proves nothing. So in step 1H, on 24 December 2026, each got a mistake that it
has to notice. All of these were tried on a computer of our own, with the same commands that GitHub runs.
On 25 December the same mistakes went to GitHub in four pull requests that were closed again without
merging. "In a pull request" links to what the gate said there, or to a real mistake that it stopped
earlier.

| Gate                  | Planted mistake                                                                          | What it said                                                 | In a pull request                                                                                                                                                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Format                | Extra spaces in one line                                                                 | Names the file                                               | [25 December](https://github.com/RodnaPamet/rodnapamet/actions/runs/51748095570/job/159974406831)                                                                                                                                           |
| Lint                  | The planted imports in `tooling/ratchets/tests/layers.test.ts`                           | Names the forbidden layer                                    | [23 December](https://github.com/RodnaPamet/rodnapamet/actions/runs/51193804261/job/158119324984)                                                                                                                                           |
| Types                 | A word where a number belongs. Lint and tests said nothing                               | TS2322                                                       | [25 December](https://github.com/RodnaPamet/rodnapamet/actions/runs/51748098905/job/159974416195)                                                                                                                                           |
| Ratchets              | One skipped test. Lint said nothing                                                      | R16: 1 found, 0 allowed                                      | [25 December](https://github.com/RodnaPamet/rodnapamet/actions/runs/51748101051/job/159974423179)                                                                                                                                           |
| Build                 | A component that uses the browser, but is not marked for it. Lint and types said nothing | Names the missing `"use client"`                             | [25 December](https://github.com/RodnaPamet/rodnapamet/actions/runs/51748102748/job/159974427960)                                                                                                                                           |
| Tests                 | The lowest age is 13 instead of 14                                                       | The test "of somebody who turns 14 tomorrow"                 | [23 December](https://github.com/RodnaPamet/rodnapamet/actions/runs/51193804261/job/158119325741)                                                                                                                                           |
| Coverage              | A new function without a test                                                            | "126 of 147 branches are not covered"                        | [25 December](https://github.com/RodnaPamet/rodnapamet/actions/runs/51748098905/job/159974416007)                                                                                                                                           |
| Coverage              | A floor lowered from 90 to 89                                                            | "branches floor fell from 90 to 89"                          | [25 December](https://github.com/RodnaPamet/rodnapamet/actions/runs/51748102748/job/159974427642)                                                                                                                                           |
| Leak crawler          | Every member may read the record of what our team did                                    | Names the address, and each kind of member who sees too much |                                                                                                                                                                                                                                             |
| Browsers              | The pages with planted faults in `apps/web/browser/faults.test.ts`                       | Names the obstacle, the size or the picture                  | [An obstacle](https://github.com/RodnaPamet/rodnapamet/actions/runs/51106681611/job/157815842212), [a page too large](https://github.com/RodnaPamet/rodnapamet/actions/runs/51209612619/job/158172680194)                                   |
| Tests notice mistakes | The same function without a test                                                         | A score of 74, below 90                                      | [25 December](https://github.com/RodnaPamet/rodnapamet/actions/runs/51748098905/job/159974416005)                                                                                                                                           |
| Both images           | A folder that the site needs is left out of the image                                    | The file that is missing                                     | [25 December](https://github.com/RodnaPamet/rodnapamet/actions/runs/51748095570/job/159974406652)                                                                                                                                           |
| New dependencies      | A package published two and a half hours before                                          | "is 149 minutes old, and must be 2880"                       | [A licence](https://github.com/RodnaPamet/rodnapamet/actions/runs/50924356835/job/157200865356), [a package of the same day and one with a known fault](https://github.com/RodnaPamet/rodnapamet/actions/runs/51748095570/job/159974406845) |
| Security analysis     | Its script got the real answers of GitHub about three commits, one with a finding        | Refuses the one, accepts the others                          | [A finding that nobody had planted](https://github.com/RodnaPamet/rodnapamet/actions/runs/51677909945/job/159745913365), [a planted one](https://github.com/RodnaPamet/rodnapamet/actions/runs/51748098905/job/159974416170)                |
| Actions               | A label with the wrong version                                                           | "WRONG actions/checkout v7.0.0"                              | [25 December](https://github.com/RodnaPamet/rodnapamet/actions/runs/51748101051/job/159974423115)                                                                                                                                           |
| Changed limits        | The lowered floor                                                                        | Names `coverage-floors.json`, and asks for approval          | [25 December](https://github.com/RodnaPamet/rodnapamet/actions/runs/51748102748/job/159984512564)                                                                                                                                           |
| **required**          | Any of the above                                                                         |                                                              | [Red with each of these](https://github.com/RodnaPamet/rodnapamet/actions/runs/51193804261/job/158140496763)                                                                                                                                |

The coverage gate, the ratchets, the browser tests, the leak crawler and the scripts in `.github/scripts`
also have tests of their own with planted faults, which run in every pull request.
