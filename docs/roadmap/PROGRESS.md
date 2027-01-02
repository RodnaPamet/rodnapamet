# Progress

One row per step that has a pull request. Status is not written here: read it from GitHub, for example
`gh api repos/RodnaPamet/rodnapamet/pulls/<number> --jq .state`.

| Step | Title                   | Pull request    |
| ---- | ----------------------- | --------------- |
| 1.1  | Monorepo and toolchain  | #1              |
| 1.2  | Continuous integration  | #1              |
| 1.3  | Coverage gate           | #1              |
| 1.4  | Ratchets                | #1              |
| 1.5  | Database                | #1              |
| 1.6  | HTTP kernel, contracts  | #3              |
| 1.7  | Jobs and outbox         | #4              |
| 1.8  | Storage, mail, settings | #5              |
| 1.9  | Test bench              | #6, #7          |
| 1.10 | Staging (part)          | #8, #19         |
| 1H   | Hardening               | #49             |
| 2.1  | Tokens, fonts, textures | #1              |
| 2.2  | Languages and spelling  | #1, #2          |
| 2.3  | Core components (part)  | #2              |
| 2.4  | Home page               | #2, #35         |
| 2.5  | Pages, old addresses    | #9              |
| 2.6  | Patterns, new sections  | #10, #11        |
| 2.7  | Supporters, contact     | #12             |
| 2H   | Hardening               | #13             |
| 3.1  | Sign-in (part)          | #14 to #18      |
| 3.2  | Safer sign-in           | #20, #24 to #29 |
| 3.3  | Roles and rights        | #30 to #32      |
| 3.4  | Who is seen             | #33             |
| 3.5  | Consent                 | #34, #35        |
| 3.6  | Data requests           | #36 to #39      |
| 3.7  | Team's console          | #40 to #45      |
| 3.8  | Old accounts            | #46             |
| 3H   | Hardening               | #47, #48        |
| 4.1  | Gazetteer               | #50             |
| 4.2  | Names through time      | #51, #52        |
| 4.3  | Map                     | #53, #54, #55   |
| 4.4  | Settlement pages        | #57             |
| 4.5  | Finding a place         | #62             |
| 4.6  | Corrections             | #63 to #69      |
| 4H   | Hardening               | #70             |
| 5.1  | Items, rights, people   | #71, #72        |
| 5.2  | Uploads                 | #73, #74        |
| 5.3  | Checking files          | #80 to #82      |
| 5.4  | Bringing photographs    | #83-#91         |
| 5.5  | Books (part)            | #92-#99         |
| 5.6  | Interviews (part)       | #100-#107       |
| 5.7  | Review and reports      | #108-#115, #131 |
| 5.8  | Browse and search       | #116-#119, #126 |
| 5.9  | Notifications           | #120, #121      |
| 5.10 | Member's home           | #122-5, #127-8  |
| 5.11 | Old recordings (part)   | #129            |
| 5H   | Hardening               | #130, #132      |
| 6.1  | Production (part)       | #133, 134, 136  |
| 6.2  | Seeing (part)           | #135, #137      |
| 6.3  | Backups (part)          | #138            |

What the steps marked "part" still need:

- 1H: the settings that only an owner can make ([1H.md](../hardening/1H.md#still-open)).
- 1.10: Ivaylo makes the test site with the command in [deploy.md](../deploy.md), and then gives it a worker.
- 2.3: the cookie dialog comes with the first thing that needs consent. Step 2.5 brought none.
- 2H: VoiceOver, TalkBack and the keyboard, each tried by a person: [2H.md](../hardening/2H.md).
- 3H: passkeys, codes and letters on real devices, a lost account given back by two of our team, and Ivaylo's
  word on the points where we differ from the standard: [3H.md](../hardening/3H.md).
- 3.1: the buttons for Google and Apple, once there are keys for both (`docs/settings.md`). The old form also
  asked for a name: that is now the first question of the page "Моят профил".
- 2.7: the proof on staging follows with 1.10.
- 4H: a hundred places checked by a person, and the visit to every page of the test site:
  [4H.md](../hardening/4H.md).
- 5H: five people over 65 add a photograph without help, and what a thousand items take up on the test site:
  [5H.md](../hardening/5H.md).
- 5.4: on staging three old photographs from a real phone.
- 6.5: the main menu leads to the archive and to the page where one adds something. Today the home page and the
  pages of places lead to the first, and the archive leads to the second.
- 5.2: on staging two questions for the storage at Google:
  [ADR 0037](../adr/0037-how-files-are-sent.md#consequences). The journey in our tests sends to a storage that is
  only pretended.
- 5.11: the table `videos` of the old site with its files, any evidence that those who speak have agreed, and
  Ivaylo's word on the report about them ([old-recordings.md](../procedures/old-recordings.md)). Until then the
  import is tried only with made-up recordings.
- 6.1: an account at Scaleway, the four records for the name of the letters, and a letter that passes SPF, DKIM and
  DMARC at Gmail and at abv.bg ([deploy.md](../deploy.md#the-real-site)).
- 6.1: the company that sends the texts to telephones.
- 6.5: before the name leads to the real site, the photographs and films of our own pages are copied to
  `gs://<project>-public/images/`. `apps/web/src/media.ts` lists them.
- 6.5: the real site asks for no password. So that nobody makes a profile there before the accounts of the old one
  have come over, it stays closed until then, and also while it is brought back from a copy (6.3). How, is not
  decided.
- 4.5: the box in the app. It comes with the app itself (phase 7) and asks the same endpoint.
- 4.2: districts of former times (околия, окръг), which only the register of the statistics institute has; its
  terms allow no list made from it. A record keeps a place as somebody wrote it from 5.1 on. Places in Приднестровие and Таврия, the rest of Albania, and the villages taken from the
  districts of Трън and Кула in 1919 are not in the list: [ADR 0026](../adr/0026-places-abroad.md).

What later steps must not forget:

- Before the first real member: a company that sends the codes by text message, chosen by Ivaylo and named on
  the page "Лични данни" (ADR 0012).
- 8.1: an admin gives one member more trees, as they give more space for files
  ([ADR 0014](../adr/0014-age-and-allowances.md)). "Данни в профила ти" then speaks of trees too.
- Before the first real member: the terms, with the rules of the site. Until then our team can suspend an
  account only for breaking the law ([ADR 0022](../adr/0022-suspension.md)). Whoever comes from the old site
  accepts them where they fill in their profile ([ADR 0023](../adr/0023-old-accounts.md)).
- Every page that shows places or a map names the sources ([places.md](../places.md)), as `MapOfWhole.tsx` does.
- 5.x: the large map gets its layers for photos, recordings, books and families when there are some
  ([ADR 0029](../adr/0029-the-large-map.md)).
- When a place that members added turns out to be one that we had, only the import can join the two pages
  ([ADR 0034](../adr/0034-missing-places.md)).
- Every step that keeps something new about a person changes that page in the same pull request. The rules for
  taking part come with the accounts.
- 1.10: a test site needs its own copies of the photographs and films (`NEXT_PUBLIC_MEDIA_URL`). Until the
  site has a storage they come from today's server, which answers a machine that asks often with a page
  instead of a picture. Today's server has no `meadow.jpg`, the first moment of the film on the home page:
  until our copies have it, people see only its colours before the film begins.
- The buttons for Google and Apple: what the page "Лични данни" says about cookies and about who learns what
  changes with them. A visit to each has to be tried on staging with real keys, because both have to agree to
  come back with a form. Apple needs the domain from which our letters come.
- 3.6: Apple tells a server when somebody takes back their consent or deletes their profile there. We have no
  address for that yet.
- 3.6: whoever has no e-mail address needs our postal address for a request about data, and it is not on the
  site yet.
- 8.1: who takes over the trees of somebody who has died, and what of them the heirs get
  ([ADR 0020](../adr/0020-deceased.md)).
- 5.1: when members have files, the copy of their data becomes a job of the worker with an archive.
- A year after the accounts of the old site have come over: delete the old hashes that are left, and the code
  that checks them ([ADR 0023](../adr/0023-old-accounts.md)).
- 6.5: on the day of the change the recordings of the old site come right after its accounts
  ([old-recordings.md](../procedures/old-recordings.md)). Whatever the report says has stayed behind is decided
  before that server is switched off.
- 6.2: somebody lets each alarm ring on the test site and sees its letter come
  ([alarms.md](../procedures/alarms.md#letting-them-ring-on-purpose)).
- 6.1: the first deployment with a worker says whether the programs that open files can be locked in at Google
  ([ADR 0076](../adr/0076-worker-and-files-at-google.md#consequences)).
- 6.2: the team's pages get a way to end the sessions of one member. At Google there is none that leaves no address
  in Google's own records ([sign-out.md](../procedures/sign-out.md)).
- 6.3: the place at the second company, the way back from there and its monthly trial come next. Then
  "Данни в профила ти" says how long somebody who has left is still in them, and
  [restore.md](../procedures/restore.md) gets the commands. The bucket with the files is not taken back to an
  older state together with the database.
- 8.x: the first history that keeps values about people encrypts them with a key per person.
- Before the first consent of somebody in a photograph or an interview Ivaylo names the number to call
  ([consent-by-telephone.md](../procedures/consent-by-telephone.md)).
- 5.7: lists for our team about people in trees and in the archive go through `redact()` too. What it opens
  beyond that needs a reason, as an account does ([ADR 0021](../adr/0021-the-record.md)).
- 5.6 and 7.3: the form for an interview shows or prints the slip of whoever agrees, as the one for a photograph
  does. "Лични данни" says what we keep about people without an account before the first of them.
- As soon as Ivaylo has named the number to call, the printed slip shows it too.
- 8.1: the owner that the leak crawler asks about gets a family from `syntheticTree()`, and it also measures
  how long an answer about a hidden person takes.
- Every new address of the API needs a fixture in `apps/web/tests/leaks/fixtures.ts`, or `pnpm test:leaks`
  fails.
- 3.x and later: a page for members is the same for everybody and asks the API for what is personal
  (ADR 0010).
- 3.x to 5.x: the parts for new sections are described in `docs/design/patterns.md`. A sample that has become
  a real page leaves `apps/web/src/patterns`.
- 8.12: how often a family name is found in a place goes through `publicTotal()` and `countedOn()` in
  `packages/domain`, and is counted again only once a quarter.
- 5.x and later: a part of a settlement's page (`apps/web/src/places/SettlementPage.tsx`) that has content loses
  its invitation. Crests and recordings are not there at all before somebody can send them.
- Before the first letter with news: a way out in one click that mail programs know, and one letter for each
  address, also if a member has asked for the news twice ([ADR 0016](../adr/0016-consent.md)).
- 5.x: old addresses of pictures and films (`/images`, `/uploads`, `/video`) get their new places when the
  archive has them. Until then they are "not found".
- 5.x: a source proves a death only once one of us has looked at the item in the archive.
- 5.5: a book of 300 pages is brought, read and searched on the test site, once there is one.
- 5.5: old maps cannot be brought on the site yet. The archive takes them, but the form does not ask for them.
- 5.7: a photograph with living people is taken when a face is covered in one picture of its item. Whoever reviews it
  looks at the others too ([ADR 0042](../adr/0042-hidden-places.md)).
- Before the public launch: the page "Лични данни" says that originals can show people whom nobody else sees.
- Before the public launch: Ivaylo names who answers for urgent legal reports, and who stands in for them
  ([urgent-legal-reports.md](../procedures/urgent-legal-reports.md)).
- 8.1: a report "this person is alive" about somebody in a tree writes the doubt `reported_alive` at once, before the
  review, as the archive does with an item ([ADR 0060](../adr/0060-anybody-can-report-an-item.md)).
- 8.1: the database refuses a second link between the same child and parent, ids are random, and version, size
  and pages of an answer are made from what `redactTree()` returns. It needs the whole tree in memory.
- 8.3: more than two parents may tell of an adoption. To be decided with the page for relatives. What a living
  person allows their relatives to see is a new part of the context of `redact()`.
- 8.4: a record that does not fit its relatives gets the doubt `unlikely` when it is saved.
- 9.3: "Моите гербове" stands beside "Моите записи" in the member's own pages, with drafts and a link for one person,
  as [ADR 0069](../adr/0069-showing-an-item-to-one-person.md) does it for items.
- 10.3: the former name of somebody deceased is shown to relatives and to nobody else.
- 7.x: passkeys in the app need two files on our site that name it, and an answer from Android names the app
  instead of the site (ADR 0012).
