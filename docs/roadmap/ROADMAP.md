# РоднаПамет: roadmap to a production platform

> Version 2, 21 December 2026, after an adversarial review by four independent reviewers (60 findings, see section 11).
> Living document. Each step is one pull request with its own prompt. A step's number is its permanent name: add 5.12, never renumber.

**Contents:** [1 What we build](#1-what-we-are-building) · [2 Where we start](#2-where-we-start-true-on-21-december-2026) · [3 Decisions](#3-decisions) · [4 Architecture](#4-architecture) · [5 Rules](#5-rules-for-every-step) · [6 Testing, coverage, ratchets](#6-testing-coverage-and-ratchets) · [7 Needed from people](#7-what-only-people-can-do) · [8 Phases](#8-phases) · [9 Risks](#9-main-risks) · [10 Running a step](#10-how-to-run-a-step) · [11 Review record](#11-what-the-review-changed)

## 1. What we are building

One platform in TypeScript, for web, iOS and Android, that keeps today's look and lets Bulgarians:

| # | Capability | Phase |
| --- | --- | --- |
| 1 | Browse every Bulgarian town and village, each with its own archive | 4, 5 |
| 2 | Contribute photos, books, documents and recorded interviews | 5, 7 |
| 3 | Record a relative on the phone, even without a signal | 7 |
| 4 | Build a family tree and view it in 2D and 3D | 8 |
| 5 | Compose a unique family crest | 9 |
| 6 | Search for kin, historical and living, and connect with them | 10 |
| 7 | See how families connect across regions and the whole country | 11 |

DNA is not part of this roadmap. The tree model leaves room for it (8.1).

## 2. Where we start (true on 21 December 2026)

| Repo | What is in it |
| --- | --- |
| `www-rodnapamet` | Empty Phalcon (PHP) skeleton, a Bulgarian sitemap, a two-table database script. **Not** the live site. |
| `api-rodnapamet` | PHP API with `users` and `videos`. Offline: its host name no longer resolves. It is replaced, not repaired. |
| `app-rodnapamet` | Xamarin.Forms app for iOS and Android, May 2021. Records interviews guided by questions. |
| `rodnapamet` | **This repository.** Public. Home of the new platform. |

**Live site, www.rodnapamet.bg.** Much richer than GitHub: hero video, red and green embroidered stripes on parchment, a clickable map of the 28 regions, region pages, published recordings, sign-in, and a members' area. Its source is only on the server, so an export is needed (0.1).

**Stores.** The App Store and Google Play pages that the site links to both return "not found".

**Data in hand.** 5,257 settlements in the app (`Mesta.json`), 265 municipalities, 28 regions. No EKATTE codes, coordinates or population. The `Kod` field has only 3,420 distinct values, so it cannot be a key. 527 names are shared by more than one settlement.

**What "the UI stays" means here.** The live site and the app are the reference. Every rebuilt page is approved once by Ivaylo, side by side with the original. From then on a machine compares every change with the approved picture (R11). New screens use only the same parts: cloth stripes, zigzag edges, parchment, gold headings in Ponomar, Alegreya body text.

## 3. Decisions

Defaults hold until Ivaylo says otherwise. Each is recorded in `docs/adr/` when its phase starts.

| # | Decision | Status |
| --- | --- | --- |
| D1 | One monorepo in `RodnaPamet/rodnapamet`, **public** | **Decided** by Ivaylo, 21 Dec 2026 |
| D2 | Living people are hidden outside their own tree until they opt in | **Decided** by Ivaylo, 21 Dec 2026 |
| D3 | Rollout in stages, releases A to D | **Decided** by Ivaylo, 21 Dec 2026 |
| D4 | New contributors are reviewed before publishing. After 5 accepted items they publish directly, **except** items with living people, recordings, children, or documents dated after 1950, which are always reviewed | Default |
| D5 | Books, photos, recordings and maps are accepted only if out of copyright (author dead for 70 years), the contributor's own work, or with written permission. Owning a print is not owning its copyright | Default |
| D6 | All texts use today's Bulgarian spelling, on every page and in the apps. Only the logo keeps the old one | **Decided** by Ivaylo, 22 Dec 2026 |
| D7 | Containers in an EU region with managed Postgres and object storage. The provider is Google Cloud | Provider **decided** by Ivaylo, 22 Dec 2026 |
| D8 | A dedicated graph database is part of the product. Neo4j Community unless the benchmark in 10.6 favours another. Dropping it needs Ivaylo | Default |
| D9 | Paid plans are not built. No donations for now (**decided** by Ivaylo, 22 Dec 2026). Entitlement checks exist from 3.3 so plans can come later | Default |
| D10 | Minimum age 14. Under 18: cannot be found, messaged by strangers, or publish living people | Default |
| D11 | Code licence: all rights reserved. Anyone can read it, nobody may reuse it | Default |
| D12 | Only members search and browse the whole archive, as in the old sitemap. Visitors see what a settlement has, each item that they open from there or that somebody sends them, and one random recording | **Decided** by Ivaylo, 2 Jan 2027 |
| D13 | Speakers in recordings appear as initials, or age and region. Name and settlement only if they agree | Default, stricter than today's site |
| D14 | No films for now: the archive and the apps take photos, documents and sound recordings. The two films of the home page stay | **Decided** by Ivaylo, 22 Dec 2026 |
| D15 | An interview that was filmed for the old site is played as sound. Its film is kept in private storage, not deleted | Default |

### Releases

| Release | Contents | Phases |
| --- | --- | --- |
| **A. Сборник** | New site, catalogue of settlements, open archive | 0 to 6 |
| **A2. Mobile** | Interview and photo capture on iOS and Android | 7 |
| **B. Род** | Family trees in 2D and 3D, family crests | 8, 9 |
| **C. Сродници** | Kin search, connected trees, messages, communities | 10 |
| **D. Съзвездие** | Regional and national family graph, general availability | 11, 12 |

A phase starts when the `H` step of every phase it depends on is green. Where a dependency names a single step, that step must be merged.

```
0.3 ─ 1 ─ 2 ─ 3 ─ 4 ─ 5 ─ 6 ──► Release A
              │   │   └─ 7 ──► Release A2 ────┐
              │   └─ 8 ───────────────────────┼─► Release B ─ 10 ─► Release C ─ 11 ─ 12 ─► Release D
              └─ 9.1 to 9.3 ─ 9.4 to 9.6 ─────┘
```

No dates are given: the pace depends on reviews, lawyers, stores and field tests more than on code. The monthly cost table is produced in 1.10, before anything is created.

## 4. Architecture

| Area | Choice | Why |
| --- | --- | --- |
| Language | TypeScript 6.0, strict | TypeScript 7 is out, but typescript-eslint and Expo do not support it yet |
| Web and API | Next.js 16 (App Router), React 19.3. API under `/api/v1` | One deployable, same stack as inflect-compliance |
| Mobile | Expo SDK 58, React Native | One codebase for both stores |
| Database | PostgreSQL, Prisma 7.10 (version 8 is a release candidate), row-level security | Source of truth |
| Search | Separate tables holding only publicly visible fields | Row-level security prevents Postgres from using text indexes, so private and public search must be apart |
| Graph | Neo4j Community, fed from Postgres | Path search and communities across millions of people. Its limits (one node, no hot backup) do not matter for a copy that can be rebuilt |
| Jobs | An outbox and a delivery table in Postgres (ADR 0007) | No Redis to run until a measurement asks for it; `pg-boss` cannot keep the order this needs |
| Files | S3-compatible storage in the EU, multipart uploads straight to it | Never on an application server's disk |
| Maps | MapLibre with our own tiles, after a redrawn version of today's region map | No per-view fees, no third-party tracking |
| 3D | three.js through react-three-fiber | Web first, embedded in the app |
| Sessions | Our own code (ADR 0012): cookies on web, one revocable session per device on mobile | `better-auth`, planned at first, does not fit our database roles, letters and contracts |

```
apps/
  web/        Next.js: pages, /api/v1 route handlers (thin)
  worker/     media processing, graph projection, mail, retention
  mobile/     Expo app
packages/
  domain/     pure rules: names, dates, kinship, visibility, crest language, layouts. No I/O
  contracts/  Zod schemas, OpenAPI, typed client used by web and mobile
  db/         Prisma schema, migrations, row-level security, repositories
  core/       use cases and policies; ports for storage, mail, queue, graph
  ui/         tokens, textures, fonts, web components
tooling/
  coverage-gate/   measures coverage and enforces floors
  ratchets/        repository-wide rules that may only get stricter
```

**Five rules that shape everything**

1. **Trees belong to people; the nation is linked, not merged.** Each tree keeps its own records. A confirmed link says "these two records are the same person". Linked records form a cluster, and the national graph shows clusters. Unlinking restores both trees untouched.
2. **A person is living until shown otherwise.** Outside the tree a person counts as deceased only with a birth more than 110 years ago, a child born more than 95 years ago, or a death with date and place backed by a source or a second member. A disputed death, or a linked record that says "living", means living. Anyone can report "this person is alive", and the record is hidden at once, before review.
3. **What is hidden leaves no trace.** Outside the tree, living people are left out completely: no placeholder, no count of children, no gap. The answer must be the same as if they had not been entered.
4. **Postgres is the truth.** Search tables, thumbnails and the graph can be deleted and rebuilt.
5. **Originals are never altered.** Uploads are kept as received in private storage. The public sees derivatives without location or device data.

**Design targets** (assumptions to size and test against): 100,000 accounts, 5 million person records, 2 million archive items, 1,000 people online at once. "Mid-range phone" means the two test devices named in `docs/devices.md`; "normal traffic" is 100 people online at once, who ask for about three pages a second. Once the site is open it is the busiest hour of an ordinary week, if that is more.

## 5. Rules for every step

Every prompt below assumes these. Step 1.1 copies G1 to G15 into `CLAUDE.md`.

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

**A step is done when** the "Done when" of its prompt holds, all required checks are green, documentation is updated, and staging shows the result. Each visible step ends with **You check**, something Ivaylo can do on staging without reading code.

## 6. Testing, coverage and ratchets

### Coverage: above 85% on every branch

In both senses: **branch coverage** of at least 85% in every workspace, checked on **every git branch** before it can merge.

inflect-compliance is the reference for the mechanism, not for the numbers. Its branch floors run from 75 to 86 (79 overall), and pages, API routes and components are outside its measurement. Here everything is measured from the first commit, while that is cheap.

| Scope | Branches | Functions | Lines | Statements |
| --- | --- | --- | --- | --- |
| `domain/visibility`, `domain/kinship`, access policies in `core` | 100 | 100 | 100 | 100 |
| rest of `packages/domain` | 95 | 95 | 95 | 95 |
| `packages/contracts`, `core`, `db`, `tooling/*` | 90 | 90 | 90 | 90 |
| `packages/ui`, `apps/web`, `apps/worker`, `apps/mobile` | 85 | 85 | 85 | 85 |
| `apps/web/app/**` on its own (pages and route handlers) | 85 | 85 | 85 | 85 |
| Changed code in the pull request | 85 | | 85 | |

How the gate works (1.3):

- **Untested files count, with all their branches.** Each test runner measures every source file, also those no test loads, and the gate compares its report with the files on disk. A file that is missing, or that has conditions but reports no branches, fails the gate.
- **A scope is measured only by its own test runner.** Reports from another runner for the same file are dropped, because their branch maps differ.
- **Nothing suspicious passes.** The gate fails on a missing report, a report from another commit, a scope without files, a scope without branches, a file that contains conditions but reports none, or a missing merge base.
- **Floors only rise.** The script compares with the merge base, and on `main` with the previous commit.
- **Small changes are treated fairly.** Under 20 changed branches, up to 2 may be uncovered.
- **Few exclusions.** Only generated code, type-only files and WebGL shells under 60 lines without conditions. Pages, layouts and route handlers are never excluded. Ignore comments count as violations (R2).
- **The gate is tested on failing projects,** and must fail.

### Test layers

| Layer | Tool | Proves | From |
| --- | --- | --- | --- |
| Unit | Vitest | Rules and calculations | 1.1 |
| Property | fast-check | What must hold for any family, name or date | 1.1 |
| Integration | Vitest with Postgres | Queries, transactions, row-level security | 1.5 |
| Contract | OpenAPI comparison | Web, app and API agree; no silent breaking change | 1.6 |
| Component | Testing Library, axe | Screens behave and are accessible | 1.9 |
| Visual | Playwright in one pinned container | The approved look has not drifted | 1.9 |
| End to end | Playwright; Maestro from 7.1 | Main journeys in a browser and on a phone | 1.9 |
| Mutation | Stryker on `packages/domain` and policies | The tests would notice a bug | 1.9 |
| Load | k6 with generated volumes | Behaviour at the design targets | 1.9 |

Speed is judged in two ways. Pull requests check things that do not vary: bytes sent, number of queries, whether the index is used, draw calls. Timings run nightly on fixed hardware, take the median of 5, and raise an alarm after two bad nights in a row.

### Ratchets

A ratchet is a repository-wide rule with a recorded baseline that may only get stricter. Each baseline is its own file, so parallel work does not collide. A rule may be marked `pending: <step>`; that stops being allowed as soon as there is something for it to inspect.

| Id | Rule | Start |
| --- | --- | --- |
| R1 | Coverage floors never fall | table above |
| R2 | `any`, `@ts-ignore`, disabled lint rules and coverage-ignore comments without a reason | 0 |
| R3 | Every exported HTTP method and server action declares contract, access rule and rate limit | 100% |
| R4 | Every table has row-level security, or an exemption with a reason | 100% |
| R5 | One generated test tries every table as a second user and as nobody, and gets nothing | 100% |
| R6 | Only `redact()` can produce the type that responses accept for people; pages cannot import repositories | 100% |
| R7 | Bulgarian and English texts have the same keys and placeholders | 0 gaps |
| R8 | Visible text written directly in code | 0 |
| R9 | Fixed download budget per page type | set in 2H |
| R10 | Serious accessibility findings | 0 |
| R11 | Difference from the approved golden images | 0.1% of pixels |
| R12 | Unbounded lists, including nested ones and raw SQL | 0 |
| R13 | Secrets in the repository | 0 |
| R14 | Known vulnerabilities, moderate or worse, that a pull request introduces | 0 |
| R15 | Images, fonts and data without a provenance entry | 0 |
| R16 | Skipped or focused tests | 0 |
| R17 | Destructive migrations; the previous release's tests must pass on the new schema | 0 |
| R18 | Every table, bucket and index with personal data registers how it is exported, erased and withdrawn | 100% |
| R19 | Automatic checks use actions pinned by commit and images pinned by digest, start read-only, never run on `pull_request_target`, and all feed the `required` job | 0 |
| R20 | Changes to the API that would break an installed app | 0 |

New advisories and expired exemptions open an issue with a 14-day limit. They do not turn unrelated pull requests red.

**R11 has two stages.** The old site cannot be matched pixel by pixel: images are re-encoded, counts are live, and contrast and touch targets improve. So Ivaylo compares each rebuilt page with the original once and approves it. That approved page becomes the golden image, one per browser and width, produced only by CI.

Lessons taken from inflect-compliance:

- **Prove that a gate fails** before trusting it. Theirs passed for months without enforcing anything.
- **Compare with the merge base,** not with a number inside the test. Hard-coded floors fell 14 points behind the real ones.
- **Fail when input is missing.** Their size budget passed silently after a framework upgrade removed the file it read.
- **Count occurrences, not files.** One translated string used to excuse a whole file.
- **No limits on file length.** They produced denser code and worse structure.
- **Name a rule after what it protects,** not after the project that introduced it.
- **Make the gate a required check** on the day it is created.

## 7. What only people can do

| Needed for | Who | Action |
| --- | --- | --- |
| 0.1 | Ivaylo | Export the live site's files and database structure. Newest app source, if newer than GitHub |
| 0.2 | Ivaylo | Retire the old system's credentials, following the private checklist |
| 0.4, 6H, 8H, 10H, 11H | Lawyer | Written approval of the legal pack for each release |
| 0.5 | Ivaylo | Confirm the consent behind each recording published today |
| 1.2 | Ivaylo | Apply branch protection and create the approval environment |
| 1.10 | Ivaylo | Open the account at Google Cloud and approve its monthly cost |
| 2.4 onwards | Ivaylo | Approve each rebuilt page next to the original |
| 5.7, 12.4 | Two or more reviewers | Review contributions; one named person for urgent legal reports |
| 5H, 7H | Volunteers | Five people over 65; five families, two without a signal |
| 6.5 | Ivaylo | Access to the domain settings, and the final go |
| 7.7 | Ivaylo | Apple and Google developer accounts that own `com.rodnapamet.app` |
| 8.2 | Native speaker with an interest in dialects | Review the kinship words |
| 9.1 | Artist | Artwork and rights for the crest elements |
| 11H | Historian | Review the wording of the national pages |

## 8. Phases

Each step has a prompt to paste into a fresh session. Every phase ends with a hardening step, `H`, whose prompt always begins with this text:

```
Do hardening step nH of docs/roadmap/ROADMAP.md. For each row of its table, write or run the check,
fix what fails, and record the result with a link to its evidence in docs/hardening/nH.md. Change no
floor, exemption or golden image. List human proofs that are still open; do not mark them done. Done
when every session proof is green in CI and every human proof has a name and a date, or is listed as
open.
```

---

### Phase 0. Rescue and baseline

**Goal:** nothing of today's site can be lost, and "the UI stays" becomes something that can be checked.
**Depends on:** nothing. Only 0.3 is needed before Phase 1; the rest needs people and runs alongside.

**0.1 Take custody of the live system**

```
The export of the live site is outside this repository. Treat it as untrusted: do not execute it. In
the project's private files write an inventory: every page and route, every form with its fields,
every table and column, every image folder, every third-party script. Describe the members' area in
detail: crest builder, tree editor, my recordings, my crests, wish cards, profile picture, sharing a
recording with another member, view counts. Map every feature to a roadmap step or to "dropped",
with a reason for Ivaylo to approve. The inventory stays private until the old site is off. Done
when a second session, given only the inventory and the export, finds no route, table or form that
is missing from it.
```

**0.2 Close the old doors**

```
In the project's private files write a shutdown checklist: which passwords, API keys, analytics and
reCAPTCHA keys the old system uses, where each is stored, who can rotate it, and how to confirm the
old value no longer works. Never write a secret value. Scan the history of all repositories with
gitleaks and add the findings privately. Done when each item has an owner and a check that proves it
is closed.
```

**0.3 Capture the reference look**

```
With Playwright capture www.rodnapamet.bg at 1440x900 and 390x844: home by section, beliefs,
reminder, terms, one region page, the cookie dialog, the open phone menu, and the map while
hovering. From a copy of the export (0.1), add every members' screen with a test account. From
app-rodnapamet add every app screen, built or reconstructed from XAML. Raw captures go to the
private files; people, names and recordings are masked before anything enters this repository. Write
docs/design/tokens.md (colours, sizes, spacing, breakpoints, textures; web and app side by side) and
docs/design/copy.md (texts verbatim in the old spelling, without team members' names, with a list of
spelling conflicts for Ivaylo). Start docs/provenance.md. Do not take cyrillicold.ttf or
izhitsa.ttf: they state no licence. Done when every public route has a capture in both widths and
every token names the file it came from.
```

**0.4 Legal pack**

```
Draft privately, in Bulgarian and English, marked DRAFT for a lawyer: impact assessment (GDPR Art.
35), record of processing, legal basis for each kind of data, privacy notice, terms, contributor
licence, content rules, complaint and takedown procedure (Digital Services Act), rules for
large-scale processing (ЗЗЛД чл. 25д), whether a data protection officer is needed, and a request
form for heirs and others with a legal interest (чл. 25е). Cover: relatives entered without knowing
(Art. 14), data about the deceased, under 14 (чл. 25в), historical research (чл. 25н), secrecy of
adoption, forced name changes and religion, elderly speakers, portraits in photos. End with numbered
questions. Done when the lawyer has a complete pack; each release then needs written approval (6H,
8H, 10H, 11H).
```

**0.5 Migration plan**

```
From the private inventory write a field-by-field mapping to the new model for users, recordings,
crests, family trees, wish cards and profile pictures. Cover how old password hashes carry over, how
old addresses redirect, how duplicates and orphans are handled, and how an import can run repeatedly
with the same result. Keep a private table of the consent behind each published recording. Default
without evidence: import as private. Done when each old table has a target or an approved "dropped",
and the plan can be rehearsed on synthetic data of the same shape.
```

**0H Hardening**

| Check | Proof |
| --- | --- |
| The export restores to a working copy on an isolated machine | Human: walk-through with screenshots, private |
| Old credentials no longer work | Human: failed sign-in recorded for each |
| Captures are complete | Session: script compares the route list with the captures |
| No personal data entered Git | Session: gitleaks and a search for e-mail addresses and phone numbers |

---

### Phase 1. Foundation

**Goal:** an empty product with the discipline of a finished one. Every gate exists before the code it guards.
**Depends on:** 0.3 for textures and tokens only; the rest can start at once.

**1.1 Monorepo and toolchain**

```
Read ROADMAP sections 4 and 5. Create the pnpm workspace with Node 24, strict TypeScript, type-aware
ESLint and Prettier. Pin exact versions: TypeScript 6.0.x, prisma, @prisma/client and its adapter
7.10.x, React 19.3.0 everywhere. Record in an ADR what must change before each can move. Forbid
imports that break the layers: domain imports nothing internal; contracts imports domain; db and
core import both; apps import all; raw SQL only in db. Write CLAUDE.md with G1 to G15, the commands
and how to run a step. Add README, SECURITY and an ADR template. Every workspace has one real test.
Done when a fresh clone passes "pnpm install && pnpm check", and a planted layering violation fails
lint.
```

**1.2 Continuous integration**

```
Create GitHub Actions: install, lint, types, tests, build, secret scan, dependency review, CodeQL,
licence check. Pin actions by commit. The repository is public: workflows from forks get no secrets
and a read-only token, pull_request_target is forbidden, secret scanning with push protection is on.
Check out full history. One final job named "required" fails if any other job failed, was skipped
without reason or did not run. Later steps add their own jobs to it. Add a job behind a protected
environment that runs when floors, exclusions, exemptions, golden images or budgets change (G15).
Write docs/ci.md with the settings Ivaylo must apply. Done when a pull request that breaks each job
in turn is blocked.
```

**1.3 Coverage gate**

```
Read ROADMAP section 6. Build tooling/coverage-gate: collect Istanbul JSON from each scope's own
runner, fail for files on disk that a report leaves out, group by scope, compare with
coverage-floors.json, and measure lines and branches changed since the merge base.
Implement every rule in "How the gate works". Print the ten files with most uncovered branches. Test
each failure with a fixture, including: an untested file with 8 branches, two different maps for one
file, a report from another commit, a scope without branches, a lowered floor, a shallow clone. Done
when one end-to-end test runs the real command on a failing project and gets a non-zero exit, and
the gate meets its floor.
```

**1.4 Ratchets**

```
Build tooling/ratchets. Each rule is a module with id, title and measure(); each baseline is its own
file. The runner fails when a count is worse than at the merge base, when a rule finds nothing to
inspect unless marked pending, and when a pending rule has something to inspect. Better counts are
recorded by a scheduled job, not by feature work. Exemptions carry a reason and an expiry date.
Implement R2, R7, R8, R13, R15, R16 and R19, with real parsers. Done when every rule has a test
that plants a violation and sees it fail, and "pnpm ratchets" prints one line per rule.
```

**1.5 Database**

```
Build packages/db: Prisma with the pg adapter, migrations and three login roles: owner (migrations),
app (requests), system (worker and sign-in, separate connection). Policies name their role and never
trust a setting for privilege. withViewer(viewer, fn) opens a transaction and sets app.user_id for
that transaction only; withSystem(reason, fn) is logged. First tables: outbox, audit_log,
idempotency_key. Tests use one database per worker cloned from a migrated template, and fail if
Postgres is missing. Add R4, R5, R12, R17 and R18. Write a seeded generator of synthetic families:
Bulgarian names with patronymics and gendered surnames, 5 to 10 generations, remarriage, unknown
parents, adoption, cousins who marry. Done when a missing or different viewer gets zero rows from
every table, and raw SQL or set_config outside packages/db fails lint.
```

**1.6 HTTP kernel and contracts**

```
Build packages/contracts and the route wrapper. defineRoute({ contract, access, rateLimit, handler
}) validates input and output with Zod, adds a request id, maps errors to { error: { code, message,
requestId } } without internals, checks access before the handler, supports Idempotency-Key on
writes and records timing. Rate limits are shared across instances through Postgres. Generate
OpenAPI 3.1 and a typed client; CI fails on drift or a breaking change. Add R3 and the types behind
R6. Ship GET /api/v1/health and /ready. Done when a route without an access rule does not compile,
and a plain exported GET or server action fails R3.
```

**1.7 Jobs and outbox**

```
Build apps/worker on tables of our own (ADR 0007). Use cases write events to the outbox in the same
transaction; the worker delivers them at least once, in order for each aggregate, with retry,
backoff and a queue of failures that can be inspected and replayed. Events carry ids, never personal
data. The test kit runs every handler twice. Done when tests show that a crash between commit and delivery loses
nothing, and two workers never process one event at the same time.
```

**1.8 Storage, mail and configuration**

```
In packages/core define ports for object storage, mail and clock, with adapters for S3-compatible
storage and SMTP and in-memory versions for tests. Parse configuration once with Zod; in production
refuse to start on missing, default or development values. Structured logs drop names, e-mails,
tokens and free text. Done when one shared contract test suite passes on both the memory and the
real adapter of each port, and a boot test covers each missing variable.
```

**1.9 Test bench**

```
Add what later phases need to be judged by: a pinned Playwright container with fonts, frozen time
and masked media for golden images (R11); axe in component and browser tests (R10); a download
budget per page type (R9); a check for vulnerabilities a pull request introduces (R14); Stryker on
packages/domain and policies, on pull requests that touch them and nightly; k6 with a generator that
can fill the database to the design targets; a nightly timing job with the rule from section 6. Done
when each tool has caught one planted fault.
```

**1.10 Staging**

```
Write an ADR comparing EU providers for containers, managed Postgres with point-in-time recovery,
object storage, CDN and mail, with a monthly cost table for launch and for the design targets. After
Ivaylo chooses, describe staging in OpenTofu and deploy main to it automatically, behind a password,
with synthetic data only. Fix the figure for "normal traffic". Done when a new environment comes up
from one documented command, and every merge appears on staging without manual work.
```

**You check:** open the staging link; it shows the version of the last merge.

**1H Hardening**

| Check | Proof |
| --- | --- |
| Each gate really fails | Session: one throwaway branch per gate, linked in `docs/ci.md` |
| Floors cannot be lowered | Session: a pull request that lowers one is refused |
| Approval cannot be bypassed | Human: Ivaylo sees a pending approval on a golden-image change |
| A fresh clone works | Session: timed in a clean container |
| Dependencies are deliberate | Session: every production dependency has one line saying why |

---

### Phase 2. Design system and public site

**Goal:** visitors feel at home at once, on a site that is faster and works on every phone.
**Depends on:** 0.3, 1.

**2.1 Tokens, fonts and textures**

```
Read docs/design/tokens.md. Put tokens in packages/ui as typed constants and CSS variables, shared
with the mobile app. Self-host Alegreya and Ponomar Unicode as subset WOFF2 files that keep Ѣ ѣ Ѫ ѫ
Ѭ ѭ; test that every character in messages/ exists in the font that shows it. Convert cloth,
parchment, zigzag and icon images to modern formats with the same repeat. Done when a test page
shows every token, no layout shifts while fonts load, and each file has a provenance entry.
```

**2.2 Languages and spelling**

```
Set up next-intl with bg and en, a language switch and localized public addresses. Write
packages/domain/orthography: folding from pre-1945 to modern spelling returns every valid modern
form (ѣ gives я or е, as in бѣлъ and бѣли; ѫ gives ъ or а, as in сѫ), and transliteration follows
the official Streamlined System plus common diaspora variants. Both serve search: old documents and
names are found from today's spelling. Property test: folding a modern word returns that word. Turn
on R7 and R8. Done when both languages are complete and no text of ours uses the old spelling.
```

**2.3 Core components**

```
Build in packages/ui, each with component, axe and visual tests in both widths: ClothHeader with the
parchment pill menu and the "Разбор" button on phones, Stripe (red, green, empty), Parchment
section, PhotoSection with the fixed background and its iOS fallback, RibbonButton, underlined
TextField, gold-edged VideoFrame, ScrollMore ("Още"), Footer, cookie dialog, Alert, Loader with the
embroidery, and a visible "Голям текст" switch. Real labels, visible focus, 44 px targets and AA
contrast are required even where the old site lacks them; record each such change in
docs/design/deviations.md. Done when the gallery shows every state and all tests pass.
```

**2.4 Home page**

```
Rebuild the home page with the original texts and order: hero video, Сборник with film and map,
Празник, Верую, Чета, Съратници, Задруга, Вход, Бъди, Приложение, footer. Redraw the region map
(today PNG layers with gold numbers) as SVG with the same colours, hover state and numbers, usable
by keyboard and touch. Until the app is released, Приложение says "Очаквайте" with an e-mail sign-up
instead of dead store badges. Respect reduced motion and data saver. Produce a side-by-side sheet,
old against new, for Ivaylo. Done when Ivaylo approves it and golden images exist for both widths.
```

**You check:** the comparison sheet, then the page on your own phone.

**2.5 Remaining pages, region pages and old addresses**

```
Rebuild beliefs, privacy, terms, reminder, 404 and error pages. Give region pages (today unstyled
lists) the site's design at /oblast/<slug> and redirect /zone/<name>. Test a redirect for every old
public address. Add sitemap, robots, canonical links and share images. Analytics load only after
consent. Public pages must stay cacheable: use a content policy based on hashes there and nonces
only on signed-in pages; if the framework's inline scripts are blocked, render per request and cache
the data. Done when each old address lands on the right page and the policy blocks a planted inline
script.
```

**2.6 Patterns for new sections**

```
Design the shell of the members' area and new sections from existing parts only: catalogue, archive
item, viewer, editor canvas, forms, lists, tables, empty, loading and error states, dialogs,
notices. Dense screens such as the tree editor use a calm parchment canvas with cloth as the frame.
Build them as a gallery on staging. Done when Ivaylo has approved three key screens: a village page,
an archive item and the tree editor.
```

**You check:** the three screens. Everything later is built from them.

**2.7 Supporters and contact**

```
Rebuild Съратници as a support page that says how to help with stories, pictures and time, without
donations (D9), and replace the Google Form under Чета with our own contact form, with spam
protection and a staff inbox. Done when a message sent on staging reaches the inbox and
is acknowledged.
```

**2H Hardening.** Also: set the R9 budgets from the approved pages.

| Check | Proof |
| --- | --- |
| Approved look is fixed | Session: R11 on every public page, two widths, Chromium and WebKit |
| Accessible | Session: axe clean. Human: VoiceOver, TalkBack and keyboard pass |
| Light | Session: R9 budgets. Nightly: largest content within 2.5 s on simulated 4G |
| Robust | Session: readable without JavaScript, long names, 200% zoom, 320 px width |
| Safe | Session: content policy and headers tested on every route |

---

### Phase 3. Accounts, consent and privacy core

**Goal:** people can join, and the rules that protect living people exist before any person is stored.
**Depends on:** 1, 2.

**3.1 Sign-up and sign-in**

```
Build accounts in our database (ADR 0012): e-mail and password (argon2id), confirmation, reset, Google
and Apple, a one-time code by phone for people without e-mail, cookie sessions on web, and for
mobile one revocable session per device with sliding expiry. Session list and sign-out everywhere.
Use the existing Вход and Бъди sections. Answers never reveal whether an account exists. Throttle
by account and by address; show a privacy-friendly challenge only on suspicion instead of reCAPTCHA.
Done when tests show that revoking one device ends only that device, and that sign-in timing does
not reveal accounts.
```

**You check:** register on staging with your e-mail and again with only your phone.

**3.2 Stronger sign-in**

```
Add passkeys and an authenticator app with recovery codes. Required for staff, optional for members.
Changing e-mail, phone or password asks for a fresh sign-in and notifies the old address. Done when
account recovery has a written procedure that a staff member alone cannot abuse, with a test for
each path.
```

**3.3 Profiles, roles and entitlements**

```
Model profile, roles (member, trusted contributor, steward of a settlement, moderator, admin) and
entitlements as data. Policies are pure functions with a table that covers every role against every
action. Under 14 cannot register; 14 to 17 get the limits in D10 and lose them at 18. A steward
never sees reporters, consent or removal requests, held items or messages. Done when the policy
table is generated into docs/access.md and mutation testing on it scores 90 or more.
```

**3.4 Living people and visibility**

```
Define the Person domain type and build packages/domain/visibility, the most important module we
have. livingStatus(person, evidence, now) follows rule 2 in section 4. redact(viewer, person,
context) returns what that viewer may see and is the only maker of the type that responses accept
(R6). Outside the tree living people are absent, without trace (rule 3). Write the attacker model
first: what an outsider, member, former relative, steward and staff member may try. Property test:
for generated families, the responses with and without a living person are identical for every
outsider. Done at 100% branch coverage and a mutation score of 90 or more.
```

**3.5 Consent**

```
Build an append-only consent record with opaque ids: purpose, text version, language, time, how it
was given (tap, spoken, signed form) and withdrawal. Purposes: being findable, publishing a
recording, a photo, e-mail, analytics. A person without an account gets a printed or SMS code and a
phone number to withdraw. Withdrawal takes effect everywhere within one hour; each later store joins
through R18. Done when tests cover withdrawal with and without an account in every registered store.
```

**3.6 Data rights and erasure**

```
Build self-service export and deletion with 14 days to change one's mind, requests from people
without an account ("I am in someone's tree"), and requests from heirs and others with a legal
interest. Never ask for a copy of an identity document (ЗЗЛД чл. 25г). Never confirm that a record
exists before identity is shown. Release only the deceased's data, without messages or living third
parties. Personal values in history are encrypted with a key per person that is destroyed on
erasure. Keep an erasure list outside the backups. Done when the R18 test erases a planted person
and then finds nothing in any store.
```

**3.7 Audit and staff console**

```
Record security and moderation events append-only, enforced by the database, with ids instead of
personal values. Build a small console: find a user, roles, suspend, requests, audit. Opening
personal data asks for a reason, which a second staff member can see. No impersonation. Done when
tests show that a staff member cannot open data without a reason, or change or delete an audit
entry.
```

**3.8 Bring over existing accounts**

```
Implement the user part of the migration plan: repeatable, dry run by default, with a report of
counts and conflicts. Old bcrypt hashes verify once and are replaced at first sign-in. Unconfirmed
accounts are not imported. Imported members see the new terms before continuing. Done when a
rehearsal on synthetic data of the same shape gives the same result twice.
```

**3H Hardening.** Also: build the leak crawler. It takes its targets from the contracts and the route tree, covers HTML, server component data, images, sitemap and files, and fails on a target without a fixture or when the owner cannot see the planted name. It asks as the owner first and then as outsiders, to catch caches.

| Check | Proof |
| --- | --- |
| Living people cannot leak | Session: crawler with eight kinds of viewer, on test records until 8.1 |
| Accounts resist attack | Session: OWASP ASVS level 2 for sign-in and sessions, each item linked to a test |
| Policy tests notice mistakes | Session: mutation score of 90 or more |
| Erasure is complete | Session: R18 test in CI |

---

### Phase 4. Every town and village

**Goal:** the first complete, correct and welcoming catalogue of Bulgarian settlements, including the ones that no longer exist.
**Depends on:** 2, 3.

**4.1 Gazetteer**

```
Model Settlement with our own short id, EKATTE as an optional external key, municipality, region,
coordinates, type (град, село, махала, колиби, манастир, курорт, квартал) and status (existing,
merged, abandoned, flooded). Import the official EKATTE files of the National Statistical Institute;
record their terms of use first. Match the app's 5,257 rows by name, type and municipality, never by
Kod, and report leftovers. Coordinates come from the official spatial data, or OpenStreetMap with
attribution. The import is repeatable and shows a readable difference first. Done when every
existing settlement in Bulgaria has one municipality, one region and a point inside it, and totals
equal the official register.
```

**4.2 Names through time and places beyond today's borders**

```
Thousands of settlements were renamed. Model names with language, spelling, kind (official, former,
Turkish, Greek, local) and years, and membership by period (околия, окръг). Add places outside
today's borders that matter to Bulgarian families: Macedonia, Aegean and Eastern Thrace, Northern
Dobrudzha, Bessarabia, Banat, the Western Outlands. These need a country and a historical unit
instead of a municipality. A record keeps the place as written and links to the settlement. Done
when searching any former name in the test set finds the present place and says why.
```

**4.3 Map**

```
Keep the region map as the entrance. A region opens a MapLibre map with our own vector tiles,
clustered settlements, counts and layers for photos, recordings, books and families, in the site's
palette. Everything on the map is also a list. Done when a network test shows no request to a third
party, and the budget for data and draw calls holds with all settlements loaded.
```

**4.4 Settlement and region pages**

```
Each settlement gets /selo/<slug>-<id> or /grad/<slug>-<id>: header photo, names through time, map,
short history with sources, archive, recordings, crests, neighbours, steward, and an invitation to
contribute that fits what is missing. Empty places look inviting. Family names appear only through
publicTotal(), one shared function: at least 10 deceased people, from trees of at least 3
unconnected verified owners, rounded, refreshed quarterly. Cached and indexed. Done when the page of
a village with nothing yet and of one with everything are both approved by Ivaylo.
```

**You check:** open your own village.

**4.5 Finding a place**

```
One place picker for web and mobile. Accepts Cyrillic, Latin, old spelling, former names, typing
errors and "с."/"гр."; always shows municipality and region, since 527 names repeat. Uses its own
index table over folded names. Keyboard and screen reader friendly. Keep 300 realistic queries with
the expected first result as a ratchet. Done when at least 95% are right and the query plan uses the
index.
```

**4.6 Stewards and corrections**

```
Members suggest corrections with a source; the steward or a moderator accepts or declines with a
reason. Every version can be compared and restored. Stewards (пазители) apply, are approved by staff
and act only in their settlements. Reports about a person never go to a steward. Done when tests
show that a steward cannot act on the neighbouring village and that any page returns to any version
in one action.
```

**4H Hardening**

| Check | Proof |
| --- | --- |
| Data is correct | Session: totals match the register. Human: 100 random settlements checked |
| Search quality | Session: 95% of the test set |
| Pages hold | Nightly: all settlement pages crawled on staging at 50 requests per second |
| Small groups stay hidden | Session: publicTotal() at 9 people, 2 trees, one owner with 3 trees |
| Credits are visible | Session: R15 for every dataset; attribution on the map |

---

### Phase 5. The open archive

**Goal:** anyone can add a photo, a book or a voice, and trust that it is kept safely and shown respectfully.
**Depends on:** 3, 4.

**5.1 Items, rights and people mentioned**

```
Model ArchiveItem (photo, album, document, book, audio, map; no film, D14) with title, description,
date as written plus a sortable range (EDTF), its calendar (Julian, Gregorian, unknown) and who
decided, settlements, holder of the original, source, rights statement, language. Never infer the
calendar from the year: the state changed in 1916, the Church in 1968, neighbours at other times;
unknown widens the range by 13 days. PersonMention holds the name as written, declared status
(living, deceased, unknown) and by whom, years, position in the photo or recording, and an optional
person. Contributors declare whether anyone living is recognisable or named. Fields map to Dublin
Core. Done when every allowed and forbidden change of state has a test: draft, uploaded, processing,
in review, published, hidden, removed.
```

**5.2 Uploads**

```
Browsers and phones send files straight to a quarantine bucket with S3 multipart uploads and
presigned 8 MB parts; the server confirms parts with ListParts and can resume after days. Limits:
photo 50 MB, document 500 MB, sound 500 MB. A film is refused with a kind explanation (D14). The
checksum is verified at the end. Abandoned uploads are cleaned. Done when 200 random interruptions
and every part boundary plus or minus one byte resume to an identical file.
```

**5.3 Processing**

```
The worker checks the real file type, scans for viruses, computes SHA-256, kindly refuses exact
duplicates, removes location and device data from derivatives, and makes images in several sizes,
and waveforms and streaming sound. Converters run without network, with limits on time and memory.
Originals move to private versioned storage whose old versions expire within 35 days of erasure.
Files are served from a separate domain through short-lived links that check visibility again. Done
when truncated, mislabelled, oversized and malicious files each end in a clear state, and killing
the worker at any stage loses nothing.
```

**5.4 Contributing photos**

```
Build the web flow: choose many photos, see progress, describe them together or one by one, pick
place and approximate year ("около 1935", "преди войната"), mark people, choose rights in plain
words. Drafts survive closing the browser. Photos less than 110 years old ask whether living people
are recognisable; if so they need consent or blurring. Answers to "Who is second from the left?" go
to the contributor and are public only after approval. A relative, steward or читалище can
contribute for someone else with that person's recorded consent. Large text, one question at a time,
no jargon. Done when the journey passes with keyboard only, on a phone and with a broken connection.
```

**You check:** add three old photos from your phone.

**5.5 Books and documents**

```
Accept a PDF or page images. Make page images, run OCR in Bulgarian, keep the text apart from the
image and let members correct it with history. Build a reader with deep zoom, two pages, search,
links to a page and a text view for screen readers. Publish IIIF manifests. The rights step applies
D5. Text is not indexed until reviewed. Measure OCR on a small labelled set that includes pre-1945
print. Done when a 300-page book uploads, reads and searches on staging, and the OCR error rate is
recorded as a ratchet.
```

**5.6 Recorded interviews**

```
Support sound recordings (D14) with chapters by question (Ценности: 13 prompts; Приказка: kind of
story), speaker, operator, age and relation. Speakers appear as D13 says. Transcripts can be typed,
imported or generated, follow playback and are searchable once reviewed. Consent is spoken at the
start, tells the speaker that their voice can identify them, and is stored with its timestamp.
Publication waits 14 days; the reviewer listens to the consent and refuses if understanding is
doubtful. Living third parties are muted or cut. Done when no path publishes a recording without
consent, and withdrawal by code works without an account.
```

**5.7 Review, reports and takedown**

```
Build the review queue with D4, assignment, reasons, templates and two people for removals.
Reviewers check captions, transcripts and images for living third parties and ЕГН. Anyone can report
an item or say "this person is alive"; they get a receipt, a decision with reasons and a way to
object, and the contributor is told. Write the procedure for urgent legal reports (Digital Services
Act Art. 18) with a named person, sealed evidence and no staff browsing. Publish yearly figures.
Done when each reason has an end-to-end test and a removed file is unreachable at every address.
```

**5.8 Browse and search**

```
Build a search table with only publicly visible fields, exempt from R4 with that reason; results are
read again through the viewer's rights. Bulgarian stemming runs in packages/domain, old spelling is
folded. Filters for place, period, kind and family name; highlighted extracts; browsing by region,
decade and collection; "Случаен запис" for a random recording. The settlement page shows its
archive as a timeline. Totals never include hidden items. Done when the plan uses the index with two
million generated items and the leak crawler covers search.
```

**5.9 Notifications**

```
Preferences by topic and channel, e-mail templates in both languages, one-click unsubscribe, digest,
push tokens for later, quiet hours. No personal or message content in e-mail or push. Done when a
member can turn off everything except security notices, and tests show nothing is sent twice.
```

**5.10 Member's home**

```
Build "Моите записи", items, crests and drafts: status, edit, withdraw, views per item without
tracking people, and sending a private link for one item to a registered member, as the old sitemap
describes. Match the old members' screens from 0.3. Done when a link stops working the moment it is
withdrawn.
```

**5.11 Bring over existing recordings**

```
Implement the recording part of the migration plan with checksums, settlement, original date and
consent status. Of a filmed interview the site plays the sound (D15). Without evidence of consent
the item is imported as private. Running it twice changes nothing. Done when Ivaylo has approved the
private report.
```

**5H Hardening.** Also: add names planted in captions, OCR and transcripts to the leak crawler.

| Check | Proof |
| --- | --- |
| Hostile files are harmless | Session: corpus of malicious files; converters cannot reach the network |
| Private means private | Session: old links stop within 5 minutes of a change |
| Trust is not a loophole | Session: a trusted contributor's living-person item still goes to review |
| Older people can use it | Human: five people over 65 add a photo without help |
| Storage cost is known | Session: cost per 1,000 items measured on staging, in `docs/capacity.md` |

---

### Phase 6. Production runway and Release A

**Goal:** the new site replaces the old one, and could be rebuilt from nothing the same day.
**Depends on:** 0 to 5. **Order inside the phase:** 6.1 to 6.4, then 6H on staging, then 6.5.

**6.1 Production environment**

```
Create production from the same code as staging (1.10), with larger sizes: managed Postgres with
point-in-time recovery, versioned storage, CDN, DNS, mail with SPF, DKIM and DMARC, secrets, budget
alerts at 50, 80 and 100%. Deployments replace instances gradually and go back with one command.
Done when production comes up empty from the documented command and passes the smoke test.
```

**6.2 Seeing what happens**

```
OpenTelemetry traces, metrics and logs without personal values; error tracking hosted in the EU;
uptime checks from outside. Targets: 99.9% available, reads under 500 ms and writes under 1 s at the
95th percentile, uploads processed within 10 minutes. Alert on symptoms, each with a runbook. Done
when every alert has been triggered on purpose on staging.
```

**6.3 Backups that restore**

```
Point-in-time recovery plus a daily encrypted copy with a second provider; files replicated. Backups
expire after 35 days. Before a restored system opens it replays the erasure and withdrawal list from
outside the backup. Write the runbook, run it into an empty project, compare counts and checksums.
Automate it monthly and alert if it fails or does not run. Targets: lose at most 5 minutes, back
within 4 hours. Done when the drill passes and proves that an erased person stays erased.
```

**6.4 Security gate**

```
Write the threat model privately: accounts, uploads, living people, staff, supply chain. Close each
threat with a test, or record privately why it is accepted. Findings and their tests become public
only after the fix is live. Run ZAP against staging, scan images, produce an SBOM, sign images,
deploy by digest. Add security.txt and an incident plan with the 72-hour notification. Done with no
open high findings.
```

**6.5 Cutover**

```
Only after 6H is green on staging. Rehearse twice with a copy of the data: freeze, import, verify
counts and checksums, switch DNS, watch, and the way back. Export every member's crests, trees and
wish cards to our storage, verified by count, and show them read-only until 8 and 9 import them.
Keep the old system, offline and private, until both imports are approved, then delete it. Tell
members by e-mail. Done when every line of docs/release-a.md is checked, Ivaylo says go, and the
redirect test passes on production.
```

**You check:** the go or no-go list. Nothing switches without your word.

**6H Hardening**

| Check | Proof |
| --- | --- |
| Restore works | Human: timed drill by someone who did not write the runbook |
| Survives failure | Session: remove a web instance, the worker and the database primary under load |
| Handles a crowd | Session: ten times normal traffic for an hour, as after a television report |
| Can go back | Session: rollback on staging in under 15 minutes |
| Lawful | Human: lawyer's written approval of the pack for Release A |

---

### Phase 7. Mobile apps

**Goal:** sit down with a grandparent in a village without a signal, and nothing is lost.
**Depends on:** 3.1, 4.5, 5.2, 5.6. Can run beside Phase 6.

**7.1 App shell in today's design**

```
Create apps/mobile with Expo and the shared tokens. Rebuild the shell of the Xamarin app: parchment,
green cloth header with zigzag, red footer with three gold icons, ribbon buttons, Ponomar titles,
the active tab at half opacity. Screens and labels exactly as in docs/design/copy.md. Unlike the old
app, keep a real back stack and support large system fonts and small phones. Set up jest-expo and
Maestro. Done when Ivaylo approves the screens next to the old ones, and golden images exist for one
iOS and one Android size.
```

**7.2 Sign-in on the phone**

```
Use the device session from 3.1 in secure storage, biometric unlock, and sign-out that wipes local
data after asking about unsent recordings. Recording works before signing in; an account is needed
only to send. Use only the generated API client. Done when an expired or revoked session never
deletes a queued item.
```

**7.3 Interview recorder**

```
Rebuild the guided interview. Ценности: 13 prompts, tap for the next, each tap marks a chapter.
Приказка: free story with a kind. Sound only (D14). Start with consent read aloud and recorded; hand
over the withdrawal code. Show remaining time and storage, allow more than the old five minutes,
pause, continue after a phone call. Write in segments so a crash loses at most 5 seconds. Then the
form: speaker, age, place (offline), description, operator, relation to me. Done when killing the
app at 50 random moments always leaves a playable recording.
```

**You check:** record someone at home in flight mode, then switch the network on.

**7.4 Photos and papers**

```
Capture or import photos and documents: edges, straightening, glare warning, front and back as a
pair, many in a row for an album. Ask who, where and when, with voice notes for people who prefer to
talk. Never change the original. Done when an album of 30 photos can be captured and described
without a connection.
```

**7.5 Offline queue and uploads**

```
Keep drafts in SQLite and media in app-private files. A small native module (URLSession on iOS,
WorkManager on Android) sends presigned parts while the app is closed. Wi-Fi only by default; ask
before using mobile data; say when offline that recording still works. Show each item's state: on
this phone, waiting, sending, received, published. Delete the local copy only after the server
confirms the checksum. Done when tests pass for flight mode, app killed, phone restarted, session
expired, full disk, server error, the same item sent twice, and an app update with items waiting.
```

**7.6 Browse and contribute on the go**

```
Settlement pages, archive viewer, my contributions with status, push notifications through 5.9,
sharing to the app from the gallery. "Near me" uses location only on request and only on the device.
Done when each journey works with the largest system font and a screen reader.
```

**7.7 Store release**

```
Find out who owns com.rodnapamet.app and App Store id 1599878357; restore the listings, or publish
new ones and record why. Prepare texts in both languages, screenshots without real people, privacy
labels that match the code, reporting and blocking, account deletion inside the app, permission
texts in Bulgarian. Automate builds, signing, test tracks, staged rollout and a switch for the
minimum version. Done when both stores approve a build and the site's badges lead to it.
```

**7H Hardening**

| Check | Proof |
| --- | --- |
| No recording is lost | Session: 200 automated runs with random interruption, zero losses |
| Works in a village | Human: five families, two without a signal |
| Old phones | Human: an hour of recording on both named test devices without a crash |
| Private on the device | Session: media unreadable to other apps, session in secure storage |
| Covered | Session: 85% branches in `apps/mobile`, Maestro journeys on both platforms |

---

### Phase 8. Family tree

**Goal:** the best place to build a Bulgarian family tree, and the most beautiful one to look at.
**Depends on:** 3, 4. Step 8.9 also needs 5; step 8.13 also needs 7.1.

**8.1 Tree model**

```
Persist the Person type from 3.4. Model Tree, membership (owner, editor, contributor, viewer), Name
(birth, baptismal, patronymic, family, married, former, прякор; with years), Event (birth, baptism,
marriage, divorce, migration, service, death, burial, custom) with date as written, calendar, place
as written and settlement, ParentChild (biological, adoptive, foster, step, unknown), Partnership
and Sponsorship (кум at a wedding, кръстник at a baptism). Facts have sources and a confidence.
Allow unknown parents, several marriages, cousins who marry, people with one name. Adoptive, foster
and unknown types are visible only to whoever entered them and the adult concerned; everyone else
sees "parent", also in history and export. Never infer ethnicity or religion. The database refuses
cycles. Leave an unused extension point for DNA. Done when the leak crawler runs on real person
records and a 50,000-person tree opens in the load test.
```

**8.2 Names, dates and kinship**

```
In packages/domain: (a) names: gendered pairs (Иванов/Иванова, -ски/-ска, exceptions), patronymics,
surnames that change each generation, folding for comparison; (b) dates: exact, about, before,
after, between, as written, in both calendars, converting only when the calendar is known; (c)
kinship: the relation as a path and as the Bulgarian word, including чичо, вуйчо, стрина, вуйна,
леля, тетка, калеко, свако, тетин, свекър, свекърва, тъст, тъща, зет, снаха, шурей, балдъза, девер,
зълва, етърва, баджанак, сват, братовчед by degree, племенник, внук, правнук, прадядо, доведен,
заварен. Families may choose the regional word. Кум and кръстник come from Sponsorship, never from
blood. Half, step and more than one path are handled. Done when relation(a,b) and relation(b,a)
agree for every generated family, and a native speaker has reviewed the table.
```

**8.3 Safety inside the family**

```
Before any tree can be shared, write the abuse cases: a violent former partner, a stalker, a
relative who refuses contact, an adoption, a family quarrel. Inside a tree a living person shows
only name and relation; dates, places, photos and contacts need that person's consent. A person can
hide from named members and can leave a tree against its owner's wishes. Provide "I do not want to
be in any tree" without an account, a pause for contested content and a quick route to a person.
Done when each abuse case has a control and a passing test.
```

**8.4 Editing and history**

```
Tree API and use cases: add a parent, partner, child or sibling in one action; edit, detach, undo.
Every change is an event with author and time, with personal values encrypted as in 3.6; any version
can be restored. Two editors at once: detect conflicts by version and show both values. Warn, never
block, on unlikely facts. Done when two browsers edit for 10 minutes with network cuts and their
histories agree.
```

**8.5 Working together**

```
Invitations are single-use, bound to an e-mail or phone, expire, and are approved by the owner.
Contributors propose, editors accept. Merge duplicates inside a tree, leaving a redirect from the
old id, and undo a merge. Transfer ownership; decide what happens when an owner leaves or dies. Done
when a forwarded invitation fails and an undone merge restores both people exactly.
```

**8.6 Two-dimensional views**

```
Layouts are pure functions: ancestors, descendants, hourglass, whole family, fan. The same input
gives the same output, cards never overlap, lines never cross cards (property tests). Draw as SVG
with only visible parts mounted, keyboard movement by relation, zoom, search, collapse, centre on
anyone, edit in place. Cards follow the parchment style with an embroidered border by branch. A text
outline carries the same information. Done when 2,000 people lay out within the fixed operation
budget and Ivaylo approves the look.
```

**You check:** add your parents and grandparents, then open every view.

**8.7 The living tree in 3D ("Дървото")**

```
With react-three-fiber draw the family as a tree: the oldest known ancestor is the trunk, each child
a branch, generations are height, leaves open a person. Positions come from a pure, tested module;
the WebGL layer stays under the exclusion limit. Instanced drawing, detail by distance, labels only
when near. Without WebGL, with reduced motion or on request, show 2D. Everything reachable in 3D is
reachable in 2D. Done when 5,000 people stay within the draw-call budget and the journeys pass with
WebGL disabled.
```

**8.8 The constellation in 3D ("Съзвездие") and transitions**

```
Draw families as constellations, after the site's own line about a million stars on the sky of
Bulgarian families. Same data contract and fallbacks as 8.7. Add smooth moves between 2D, tree and
constellation that keep the same person in focus. Done when a round trip through all three ends on
the same person, and frame rates on the named devices are recorded.
```

**8.9 Evidence and memories**

```
Link PersonMentions from the archive to people in a tree; removing the link keeps the mention.
Connect a photo, a document page or a moment in a recording to a fact. The person page becomes a
life story: timeline, places on a map, portraits by age, voice. "This is my grandfather" on an
archive item asks the contributor first. Visibility is the stricter of the two sides. Done when the
crawler finds nothing through such links.
```

**8.10 Import and export (GEDCOM)**

```
Import GEDCOM 5.5.1 and 7.0 from MyHeritage, Ancestry, Geni and FamilySearch, including Bulgarian
text in old encodings. Preview counts, warnings and losses. Imported deaths without support count as
living outside the tree (rule 2). Check every import against the erasure list. Map places with
confirmation. Parse as a stream with limits; treat the file as hostile. Only owners can export
living people, after a warning; all others get deceased only. Add GEDCOM to the data export of 3.6.
Done when export then import returns the same tree for deceased-only trees, and one hour of fuzzing
finds no crash.
```

**8.11 Print and share**

```
Poster and book as PDF with embedded fonts, A4 to A0, in the site's style, with the crest when there
is one. Share links expire and show a chosen part; living people are always absent from links, files
and social pictures. Done when the crawler covers PDF, picture and link outputs.
```

**8.12 Browse shared trees**

```
Let owners share the deceased part of a tree. Browse shared trees by settlement and family name, as
the old sitemap describes, and add family names to settlement pages through publicTotal(). Done when
a tree that stops being shared disappears from browsing within one hour.
```

**8.13 Trees in the app**

```
View, add and edit people, and start an interview or photo from a person's page. Own trees can be
read offline and edits wait in the queue. The 2D view is native; the 3D scene is the web one,
embedded with a short-lived pass. Done when the measurements on both devices and the choice are
recorded in an ADR.
```

**8H Hardening**

| Check | Proof |
| --- | --- |
| Rules hold for any family | Session: property tests over 10,000 generated families |
| No living person leaks | Session: crawler over trees, shares, PDF, GEDCOM and pictures |
| A false death does not expose anyone | Session: every case of rule 2, including a hostile import |
| Large trees work | Nightly: 50,000 people open under 2 s, one edit under 300 ms |
| Lawful | Human: lawyer's written approval for Release B |

---

### Phase 9. Family crest

**Goal:** every family can compose a crest that is unmistakably theirs.
**Depends on:** 9.1 to 9.3 on 3H; 9.4 on 4.1, 5.7 and 8.1; 9.5 on 7.1, 8.8 and 8.11. Matching the old builder needs 0.1.

**9.1 Crest language and artwork**

```
The old sitemap defines a crest: background colour, foreground colour, embroidery (шевица), animal,
motto and family name, each crest unique. Write packages/domain/crest as a versioned description of
exactly these, with contrast rules. Shield shape and division are optional extras for Ivaylo to
approve. No crowns, helms or marks of rank. Lions are allowed, but not a crowned golden lion on dark
red, which is the state arms. Keep a reviewed list of refused symbols. Bring in the old artwork from
the export by layer; draw missing elements as SVG with recorded authorship. Each element has a
Bulgarian name, a region and a short meaning with its source. Done when every old crest can be
expressed in the new language.
```

**9.2 Drawing**

```
A pure function turns a description into SVG, identical on server, web and phone, from icon to
poster, with a one-colour version and PNG and PDF export. Mottos up to 60 characters fit the ribbon
in either spelling. Done when every element has a snapshot, every generated description draws
without overflow, and exported SVG contains no scripts or outside links.
```

**9.3 Builder**

```
Rebuild the builder with the old steps: choose layers, see the crest change at once, undo, compare
drafts, start from a region's embroidery, "Изненадай ме" within the rules. Works by touch and
keyboard. Done when it passes side by side with the old screens and Ivaylo approves it.
```

**You check:** compose your family's crest.

**9.4 Unique, registered, shown**

```
On publishing, compute a fingerprint of the visible design, refuse an identical one and warn about
close ones. Register it to a family name and tree, with a certificate page. Families share surnames,
so a crest never claims a whole surname. A settlement is shown only by explicit choice, with a
warning that in a small village it can identify a family. Galleries by settlement and region. Mottos
are reviewed. Done when 1,000 simultaneous publications of the same design leave exactly one.
```

**9.5 Crest in use**

```
Show the crest on profile, tree, cards, 3D scenes, posters and the app. Members of the tree may use
it; the owner decides who may change it. Prepare print files for goods, without a shop. Done when
changing a crest updates every place within a minute.
```

**9.6 Wish cards and old crests**

```
Rebuild the wish cards from the export (background, crest, text, picture to send) and import
members' old crests and cards. Done when the counts match the private report and Ivaylo approves ten
samples.
```

**9H Hardening**

| Check | Proof |
| --- | --- |
| Uniqueness holds | Session: test of 9.4 in CI |
| Drawing is stable | Session: same picture on Chromium, WebKit, server and app |
| Artwork is ours to use | Session: R15. Human: signed statement of each artist, kept privately |
| Nothing offensive | Session: refusal list tested against bypasses |

---

### Phase 10. Finding kin

**Goal:** people find relatives they did not know they had, and nobody is found who does not want to be.
**Depends on:** 8H.

**10.1 "This is me"**

```
Let a member claim the record that represents them. A claim needs the tree owner's confirmation and
one independent proof; the person's known contacts are told, and it waits 7 days. Contested claims
freeze as hidden. Only a verified claimant can opt in to being found. Done when an impostor's claim
fails in every way listed in the attacker model.
```

**10.2 Being findable**

```
A kin profile apart from the account: family names, settlements, years, whom I am looking for. Off
by default. One screen shows exactly what others will see. Audience: everybody, members, or verified
relatives. A settlement or surname that a member typed in never widens access. Former names of a
living person are shown only if that person chooses it, name by name. Never under 18. Done when
turning it off clears every store within one hour.
```

**10.3 Kin search**

```
Search shared deceased people, findable members, archive items and crests by name, former name,
patronymic, прякор, settlement, years and relatives' names, tolerant of spelling, old orthography,
Latin letters, gendered surnames and renamed villages. Uses its own table of visible fields. Results
say why they match and never hint at hidden ones. For the deceased, name changes from the renaming
campaigns stay inside the tree unless the owner publishes them after a warning. Set a daily limit of
distinct people per member. Keep 200 searches with known answers as a ratchet. Done when the plan
uses the index with five million generated people.
```

**You check:** search for a great-grandparent by village and surname.

**10.4 Suggested matches between trees**

```
The worker finds probable same people in different trees: narrow by folded surname, settlement and
decade, then score names, dates, places and relatives with a documented probabilistic model.
Deceased people only. Records with hidden parent types (8.1) never take part. Show evidence for and
against in words, not a bare percentage. Accept, reject or postpone; rejected pairs do not return.
No tree data goes to an outside AI service. Done when precision is 95% or more on families with
known truth, recorded as a ratchet with recall.
```

**10.5 Linking trees**

```
A link is a pair of records confirmed by both owners. Clusters are the connected components of these
links; on unlinking, recompute only the component concerned. A link that enlarges a cluster tells
all its owners, any of whom can leave. Two people of one tree in a cluster is a conflict to resolve.
If any record in a cluster is living, the cluster is living. Show differences and let owners copy
facts with sources. Done when tests cover unlinking in the middle of a chain, contradictions, and an
owner deleting the account.
```

**10.6 Choose the graph database by measurement**

```
Generate a synthetic nation: 5 million people, 5,257 settlements, marriages between nearby villages
and migration to cities. Compare Neo4j Community, Apache AGE and plain Postgres on: closest
connection between two people, neighbourhood, totals between settlements, communities, full rebuild,
memory, effort to operate. Keep the engine behind the GraphStore port with one contract test suite.
A graph database is part of the product (D8); the measurement chooses which one, and Neo4j wins a
tie. Done when the ADR contains the numbers.
```

**10.7 Feed the graph**

```
The outbox drives a projection of clusters, parent, partner and sponsor relations, settlements and
events. A living person is an opaque id with no attributes. No names or free text at all. Rebuild
into a second instance, compare totals, then switch the address. A nightly check compares with
Postgres. Consent, erasure and "this person is alive" go first in the queue; register the store in
R18. Done when a rebuild and the live projection give the same graph.
```

**10.8 How are we related?**

```
Find the closest connections between two people through linked trees, as a sentence with the
Bulgarian kinship word and as a drawn path. A path is shown only if every living person on it has
agreed; otherwise the answer is the same as "no connection found" and those people are asked
privately. Up to 14 generations. Done when the two answers cannot be told apart by content, size or
time.
```

**10.9 Contacts and messages**

```
Contact requests with a reason, private messages between contacts with archive links, mute, block,
report, and notices without content. No messages from strangers. Server-sent events with polling as
a fallback. Explain deletion clearly. Warn about scams, above all requests for money. Done when a
blocked person can learn nothing about the block, and R5 covers every table.
```

**10.10 Communities**

```
A community for each settlement and for families: discoveries, questions ("Кой помни воденицата
в...?"), events, memorial days. In time order, without engagement ranking or endless scrolling. City
groups and time zones for the diaspora, complete in English. Weekly digest through 5.9. Reports
about a person go to staff outside that settlement. Done when a steward's tools are proven to stop
at the edge of the settlement.
```

**10H Hardening**

| Check | Proof |
| --- | --- |
| Consent is real | Session: findability off clears search, cache and notices within one hour |
| Harvesting fails | Session: 50 accounts together get no more people a day than the limit in 10.3 allows |
| Suggestions are honest | Session: precision and recall published in the repository |
| Abuse cases are closed | Session: a test for each. Human: staff drill |
| Lawful | Human: lawyer's written approval for Release C |

---

### Phase 11. The national family graph

**Goal:** see how families connect villages, regions and the country, without exposing anyone.
**Depends on:** 10.7.

**11.1 Regional and national totals**

```
Compute levels: country, region, municipality, settlement, family name in a settlement. Between
places: marriages, migration, shared ancestors, by decade. Everything goes through publicTotal()
from 4.4, with rounding and quarterly refresh so that comparing levels, periods or versions reveals
no group. Living people are not counted. Describe the method in Bulgarian for the public. Done when
an attack test that subtracts neighbouring levels, periods and daily copies recovers no group under
10 people or 3 trees.
```

**11.2 Graph API**

```
Endpoints for a level with its area and period, for opening one node, for the links between two
places, and for 10.8. Responses are capped, paged and cached and say when something was left out.
Every node passes visibility on the way out, even though the graph should already be clean. Done
when the crawler covers the API and the platform works with the graph switched off.
```

**11.3 Explorer: country to village**

```
One continuous journey on the web: map of Bulgaria, regions as constellations, settlements, family
names. Zooming moves between levels, a slider plays the decades. sigma.js draws the network,
MapLibre the ground, layout runs in a worker. Table and text alternatives for every view. Done when
20,000 visible nodes stay within the draw budget on a laptop and 3,000 on a phone, and Ivaylo
approves the look.
```

**11.4 Explorer: families and people**

```
Continue the journey to families and shared deceased people, with filters by family name, region and
period, and "Къде се свързва моят род?" starting from the member's own tree. Reuse the constellation
of 8.8. Done when going from the country to one's great-grandparent and back works by mouse, touch
and keyboard.
```

**You check:** start from Bulgaria and travel to your own family.

**11.5 Stories in the data**

```
Pages built from totals: where a family name lives and how it spread, which villages married one
another, where people from a settlement went. Each has a chart, a plain sentence, the method and the
number of people behind it. Say clearly that this shows contributed trees, not the whole population.
No claims about ethnicity or origin. Done when a historian has reviewed the wording.
```

**11H Hardening**

| Check | Proof |
| --- | --- |
| No one can be singled out | Session: attack test of 11.1 in CI |
| Rebuild works | Nightly on staging: full rebuild under 4 hours without interrupting members |
| The graph equals the truth | Session: drift check at zero for 14 days |
| Failure is contained | Session: journeys pass with the graph stopped |
| Withdrawal reaches it | Session: R18 with the graph included |
| Lawful and fair | Human: lawyer's approval for Release D; historian's review |

---

### Phase 12. National scale and general availability

**Goal:** ready for national television, for a security firm, and for the next ten years.
**Depends on:** all.

**12.1 Load and capacity**

```
Run k6 journeys at the design targets and at ten times normal traffic. Fix the slowest five paths.
Record limits, bottlenecks and the next scaling step with its cost in docs/capacity.md. Add Redis,
read replicas or a search engine only where a measurement asks for it. Done when the targets hold
for two hours.
```

**12.2 Outside review**

```
Prepare scope and environment for an external penetration test and a privacy audit. Work on findings
privately: failing test, fix, release, then publish the test. Update the impact assessment. Publish
a page for responsible disclosure. Done when the testers confirm in writing that no high finding is
open.
```

**12.3 Accessibility review**

```
WCAG 2.2 AA review by an outside specialist, with people who rely on assistive technology and people
over 65. Fix, retest, publish the statement in both languages. Done when no serious finding is open.
```

**12.4 Running the community**

```
Handbook for stewards and reviewers, training, decision examples, duty schedule, rules for
wellbeing, and figures: waiting time, reversals, reports. Simulate a week with a wave of
contributions and a coordinated attack. Done when the drill keeps waiting time under two days.
```

**12.5 Partner archives**

```
Bulk intake for museums, читалища, churches and state archives: metadata templates, validation,
rights agreement, partner page and credit, export back to the partner and to Europeana. Done when
one partner's pilot collection is published and returned complete.
```

**12.6 Long-term keeping**

```
Yearly checksum verification of all originals, format watch, a documented full export that another
organization could run without us, and a succession plan for the archive. Done when the export loads
into an empty installation and the counts match.
```

**12.7 General availability**

```
Check every "Done when" and every hardening row again on production. Review budgets, alerts,
runbooks, texts and contacts. Done when docs/ga.md is complete, no human proof is open and Ivaylo
approves.
```

**12H Hardening**

| Check | Proof |
| --- | --- |
| Holds under load | Session: ten times normal traffic for two hours |
| Recovers from disaster | Human: unannounced drill within the times of 6.3 |
| No open high findings | Human: letter from the testers |
| Still disciplined | Session: every ratchet at or better than its first target |

---

## 9. Main risks

| Risk | What we do about it |
| --- | --- |
| A living person is exposed | Absent by default, one visibility function, leak crawler in every release, review of text and faces |
| The archive stays empty | Release A early, stewards, field days with the app, partner archives |
| The members' area cannot be rebuilt faithfully | Export requested; new screens follow the public design until it arrives |
| Illegal or stolen uploads | Review, rights step, reports, takedown, a named person for urgent cases |
| Wrong links between trees spread | Both owners confirm, evidence shown, unlinking restores everything |
| 3D becomes a toy | The 2D view is complete by itself; 3D has a budget |
| Human proofs hold up releases | They are listed in section 7 from the start, so they can be arranged early |
| Too much at once | Each release is useful alone |

## 10. How to run a step

1. Start a fresh session on the latest `main`.
2. Say: "Do step 5.2 of docs/roadmap/ROADMAP.md", and paste its prompt.
3. Look at staging and do the "You check", if there is one.
4. After merging, add the pull request's number to `docs/roadmap/PROGRESS.md`. Status is read from GitHub, not written by hand.

## 11. What the review changed

Four independent reviewers attacked version 1 on privacy and law, architecture, testing, and faithfulness to the request. The changes that matter most:

| Finding | Change |
| --- | --- |
| One click could mark a living person as dead and expose them | Rule 2 in section 4: deaths need support; "this person is alive" hides at once |
| "Жив роднина" placeholders reveal people through patronymics | Rule 3: living people leave no trace outside the tree |
| Anyone could claim to be someone else and make them findable | New step 10.1 |
| Trees shipped before the protection against abuse | New step 8.3, before any sharing |
| Faces, captions and voices cannot be redacted by a function | Declaration and review in 5.1, 5.4, 5.6, 5.7 |
| Untested files could add zero branches and flatter the coverage | Gate rules in section 6 |
| A pixel comparison with the old site could never pass | Two-stage R11 |
| Privacy tests would have passed on empty stores | R18, and a crawler that fails without fixtures |
| Search with row-level security cannot use text indexes | Separate search tables |
| Mobile tokens and uploads would not work as first described | 3.1, 5.2 and 7.5 rewritten |
| Cutover came before the restore and load tests | 6H before 6.5 |
| Nothing to look at until Phase 6 | Staging in 1.10, "You check" lines |
| Members' old crests and trees would have been deleted | 0.5, 6.5, 9.6 |
| "How are we related" needed a graph that came later | Graph steps moved into Phase 10 |
| The graph database was optional | D8: required, only the engine is open |
