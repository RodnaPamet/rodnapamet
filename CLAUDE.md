# РоднаПамет

A platform for Bulgarian families: every town and village with its own open archive, recorded family
stories, family trees, crests, and a way to find one's kin. The plan is
[docs/roadmap/ROADMAP.md](docs/roadmap/ROADMAP.md).

## Commands

```
pnpm install          Node 24 and pnpm 10, both named in this repository
pnpm check            everything below; the slow parts run side by side
pnpm dev              the site on this computer, at http://localhost:3000
pnpm worker           delivers events; "pnpm worker failures" lists what was given up; "pnpm worker index-again" renews the search
pnpm db:start         a throwaway PostgreSQL for the tests; "pnpm db:stop" deletes it
pnpm db:fill          a second database in it, as full as the site is planned to become
pnpm files:start      the same for files; "pnpm files:stop" deletes it
pnpm mail             shows the letters that "pnpm worker" sends, instead of delivering them
pnpm scanner          looks at files that somebody sends; it knows one harmful file, for trying it
pnpm images:try       builds what a server gets and tries it with Docker; docs/deploy.md
pnpm format           rewrites files to the agreed format
pnpm lint             ESLint with types, including which workspace may import which
pnpm typecheck
pnpm test             all workspaces; inside one workspace: pnpm exec vitest
pnpm test:browser     look, accessibility and size of the built site in real browsers; docs/browser-tests.md
pnpm test:leaks       asks the built site everything as every kind of visitor; docs/visibility.md
pnpm test:mutation    plants small mistakes in packages/domain and counts those that no test notices
pnpm speed            times the built site on the full database; docs/ci.md
pnpm crawl            visits every page of the built site, 50 a second; docs/ci.md
pnpm coverage:gate    compares the reports of the last test run with coverage-floors.json
pnpm ratchets         the repository's own rules, one line each
pnpm new-packages     refuses packages of a change that are too young or not from npm; docs/dependencies.md
pnpm openapi          writes packages/contracts/openapi.json again after a contract changed
pnpm access-table     writes the table in docs/access.md again after the rights of a role changed
pnpm places <folder>  compares the list of places with new files of the statistics institute; docs/places.md
pnpm place-names <folder>  the same for the former names of places
pnpm places-abroad <folder>  the same for places beyond today's borders
pnpm map-files <folder>  draws the files of the map again; docs/places.md
pnpm build            the site as visitors get it
```

`coverage:gate`, `ratchets` and `new-packages` compare with `origin/main`, so fetch it first.
[docs/start.md](docs/start.md) begins with an empty computer.

## Where things go

| Folder                                   | Holds                                                                  |
| ---------------------------------------- | ---------------------------------------------------------------------- |
| `packages/domain`                        | Rules without input or output: names, dates, kinship, who may see what |
| `packages/contracts`                     | Shapes of requests and answers, shared by web and app                  |
| `packages/db`                            | Everything that knows SQL                                              |
| `packages/core`                          | Use cases and access policies                                          |
| `packages/ui`                            | Colours, textures, fonts, components                                   |
| `apps/web`, `apps/worker`, `apps/mobile` | Thin shells around the above                                           |
| `tooling/*`                              | The checks themselves, and the tool that makes the list of places      |

Imports name the file with its extension (`./egn.ts`), because Node runs these files directly.
Decisions are in `docs/adr`. Write one when a later session would otherwise ask "why?".

## How to run a step

1. Start on the latest `main`. Read the step in the roadmap, its phase, and sections 4 to 6.
2. Do the step, with tests in the same commit.
3. Run `pnpm check`.
4. Open one pull request named after the step, and add its number to `docs/roadmap/PROGRESS.md`.

## Rules

Copied from section 5 of the roadmap. If they differ, the roadmap is right.

- **G1.** One step, one fresh session, one pull request. If a step grows beyond about 1,500 changed lines without tests, split it and say so.
- **G2.** Route handlers and screens stay thin. Rules live in `packages/domain`, use cases in `packages/core`, SQL in `packages/db`.
- **G3.** Every endpoint has a contract, an explicit access rule and a rate limit. Without them it does not compile.
- **G4.** Anything about a person goes through the visibility function, including staff lists and logs. Free text, faces and voices cannot be redacted by a function, so they are covered by declaration and review (5.1, 5.7).
- **G5.** No `any`, no `@ts-ignore`, no disabled lint or coverage rule without a written reason beside it.
- **G6.** Tests come with the code, at the lowest level that can prove the behaviour. A bug fix starts with a failing test.
- **G7.** Integration tests use a real Postgres. If the database is missing the suite fails; it never skips.
- **G8.** All visible text lives in `messages/`. Bulgarian first, English complete.
- **G9.** Migrations only add. Removing a column takes two releases (R17).
- **G10.** Never store or show an ЕГН: Bulgarian law forbids free public access to it (ЗЗЛД, чл. 25ж). Text fields refuse a valid ЕГН, and a person checks every document dated after 1976 before publication.
- **G11.** Every third-party image, font, sound and dataset has an entry in `docs/provenance.md` with its source and licence. "Unknown" stays out of this repository.
- **G12.** No screenshots, fixtures or seeds with real people. Use the synthetic family generator (1.5).
- **G13.** This repository is public and its history is permanent. No secrets, personal data, consent evidence, weaknesses of running systems, unfixed security findings, contracts, or partners under negotiation. Those live in the project's private files. Code may be ported from inflect-compliance, which belongs to the same owner (Ivaylo's decision, 22 December 2026). It then follows the rules here like any other code, and the pull request names what was ported.
- **G14.** Two kinds of proof. **Session proof** is automated and blocks the merge. **Human proof** needs a person, a real device or an outsider; it is recorded with name, date and evidence, and blocks the release. A session never marks human proof as done.
- **G15.** Changing a floor, exclusion, exemption, golden image or budget needs Ivaylo's approval through the protected environment set up in 1.2.
