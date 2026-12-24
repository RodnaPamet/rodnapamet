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
| New dependencies (GitHub only)                  | A new package with a known vulnerability, or with a licence outside `.github/dependency-review.yml`                                                                                              |
| Security analysis (GitHub only)                 | Unsafe patterns that CodeQL finds in the code and in these workflows                                                                                                                             |
| Actions are what their label says (GitHub only) | A pinned action whose commit is not the version written beside it                                                                                                                                |
| Changed limits need approval (GitHub only)      | A change to a floor, baseline, approved image, budget or time limit that Ivaylo has not approved                                                                                                 |
| **required**                                    | A merge while any job above failed, was cancelled or did not run                                                                                                                                 |

## Every night

Some things vary from one computer to the next, or go wrong without a change to the code. They would
make pull requests red by accident, so `.github/workflows/nightly.yml` looks after them on `main`.

- **Speed with 100,000 members.** `pnpm db:fill` fills a database to the size the site is planned for.
  `pnpm speed` then sends as many visits as 1,000 people online would cause, and compares how long 95 of
  100 answers take with the limits in `speed.json`. It measures five times and takes the middle. The run
  turns red when the same page was too slow two nights in a row. One bad night can be the fault of a
  busy computer. GitHub also gives us a different computer every night, so the limits leave room. The
  timing on fixed hardware comes with the staging server.
- **First sight on a slow phone line.** `pnpm phone-line` builds the site and visits each type of page three
  times as a phone would on slow 4G. The largest part of the page must be there within 2.5 seconds. A film
  and photographs that weigh as much as ours come from this computer, because the real ones are on a
  server that is not ours to burden. Afterwards, run `pnpm build` again: the site it leaves behind looks for
  its photographs in the wrong place.
- **Security holes and ended exceptions.** `pnpm watch-problems` asks which packages in the lock file have
  become known as insecure, and which exceptions from the ratchets have ended. Each gets an issue with 14
  days to fix it. After that the run is red until it is done, and then the issue closes by itself. If
  an advisory does not concern us, add it to `auditConfig.ignoreGhsas` in `pnpm-workspace.yaml` with the
  reason.

Each also gets a planted fault: a site that answers a little too slowly, a home page whose first picture
is missing, and a package with known holes. The run fails if that goes unnoticed. To see it at any time, start "Nightly" under
[Actions](https://github.com/RodnaPamet/rodnapamet/actions). GitHub stops nightly runs after 60 days
without a commit.

## After every merge

`.github/workflows/staging.yml` brings `main` to the test site and asks it for its version
([deploy.md](deploy.md)). It does nothing as long as the variable `STAGING` is missing, which says where that
site is.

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

## Adding a job

Add it to `ci.yml` and to the `needs` list of `required`; rule R19 fails if you forget. Pin actions by
commit with the version in a comment, and images by digest. If a job may be skipped, write the reason into
`.github/scripts/check-required.sh` and a test for it.

## Proof that each gate fails

A gate that has never failed proves nothing. Most are tested in this repository: the coverage gate, the
ratchets and Stryker run on projects with planted faults, the browser tests on pages with planted
faults, and the scripts of the `required` job have their own tests. The jobs marked "GitHub only" are
proven in step 1H with one throwaway pull request each, linked here.
