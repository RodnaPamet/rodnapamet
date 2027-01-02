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
| 5.7  | Review and reports      | #108-#115       |
| 5.8  | Browse and search       | #116-#119       |
| 5.9  | Notifications           | #120, #121      |
| 5.10 | Member's home           | #122, #123      |

What the steps marked "part" still need:

- 1H: the settings that only an owner can make ([1H.md](../hardening/1H.md#still-open)).
- 1.10: Ivaylo makes the test site with the command in [deploy.md](../deploy.md). After the letter company is
  chosen it gets a worker and storage for files.
- 2.3: the cookie dialog comes with the first thing that needs consent. Step 2.5 brought none.
- 2H: VoiceOver, TalkBack and the keyboard, each tried by a person: [2H.md](../hardening/2H.md).
- 3H: passkeys, codes and letters on real devices, a lost account given back by two of our team, and Ivaylo's
  word on the points where we differ from the standard: [3H.md](../hardening/3H.md).
- 3.1: the buttons for Google and Apple, once there are keys for both (`docs/settings.md`). The old form also
  asked for a name: that is now the first question of the page "Моят профил".
- 2.7: the proof on staging follows with 1.10.
- 4H: a hundred places checked by a person, and the visit to every page of the test site:
  [4H.md](../hardening/4H.md).
- 5.4: on staging three old photographs from a real phone.
- 6.5: the main menu leads to the archive and to the page where one adds something. Today the home page and the
  pages of places lead to the first, and the archive leads to the second.
- 5.2: on staging two questions for the storage at Google:
  [ADR 0037](../adr/0037-how-files-are-sent.md#consequences). The journey in our tests sends to a storage that is
  only pretended.
- 5.3: on a server the virus scanner needs 3 GB of memory and new signatures every day
  ([ADR 0038](../adr/0038-what-happens-to-a-sent-file.md#consequences)), and the bucket of what stays needs the rule
  that ends deleted originals after 30 days ([ADR 0040](../adr/0040-originals-and-links.md#consequences)).
- 4.5: the box in the app. It comes with the app itself (phase 7) and asks the same endpoint.
- 4.2: districts of former times (околия, окръг), which only the register of the statistics institute has; its
  terms allow no list made from it. A record keeps a place as somebody wrote it from 5.1 on. Places in Приднестровие and Таврия, the rest of Albania, and the villages taken from the
  districts of Трън and Кула in 1919 are not in the list: [ADR 0026](../adr/0026-places-abroad.md).

What later steps must not forget:

- Before the first real member: a company that sends the codes by text message, chosen by Ivaylo and named on
  the page "Лични данни" (ADR 0012).
- 5.10 and 8.1: an admin gives one member more space or more trees (`extra_allowance`) once there is something to
  measure. That needs an action in [access.md](../access.md), an act in the record of our team with who gave
  it, and a sentence on "Данни в профила ти".
- Before the first real member: the terms, with the rules of the site. Until then our team can suspend an
  account only for breaking the law ([ADR 0022](../adr/0022-suspension.md)). Whoever comes from the old site
  accepts them where they fill in their profile ([ADR 0023](../adr/0023-old-accounts.md)).
- Every page that shows places or a map names the sources ([places.md](../places.md)), as `MapOfWhole.tsx` does.
- 5.x: the large map gets its layers for photos, recordings, books and families when there are some
  ([ADR 0029](../adr/0029-the-large-map.md)).
- When a place that members added turns out to be one that we had, only the import can join the two pages
  ([ADR 0034](../adr/0034-missing-places.md)).
- 5.11: four pairs of villages have the same name, kind and municipality in the old app
  ([places.md](../places.md)). A person decides which one a recording belongs to.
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
- 5.11: the recordings of the old site find their member through `old_account`.
- 6.2: an alarm for an event that has waited for an hour, because it was given up or because no worker knows it
  ([ADR 0007](../adr/0007-our-own-deliveries.md)).
- 6.3: when there are backups, "Данни в профила ти" says how long somebody who has left is still in them, and
  [restore.md](../procedures/restore.md) gets the commands. The bucket with the files is not taken back to an
  older state together with the database.
- 8.x: the first history that keeps values about people encrypts them with a key per person.
- 5.10: our team finds the consent of somebody who calls also by the photograph or the interview. Before
  the first of them Ivaylo names the number to call
  ([consent-by-telephone.md](../procedures/consent-by-telephone.md)).
- 5.7: lists for our team about people in trees and in the archive go through `redact()` too. What it opens
  beyond that needs a reason, as an account does ([ADR 0021](../adr/0021-the-record.md)).
- 5.6 and 7.3: the form for an interview shows or prints the slip of whoever agrees, as the one for a photograph
  does. "Лични данни" says what we keep about people without an account before the first of them.
- 5.10: what somebody has agreed to, in their profile and behind the code of a slip, leads to the photograph. Today
  it says only that there is one.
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
- 5.9: our team can cover a face or mute a moment itself, where the contributor does not answer. Today it sends the
  item back and says what to cover ([ADR 0058](../adr/0058-who-looks-at-what-is-brought.md)).
- 5.10: pages that were photographed one by one follow the names of their files. Nobody can change their order later.
- 5.7: a photograph with living people is taken when a face is covered in one picture of its item. Whoever reviews it
  looks at the others too ([ADR 0042](../adr/0042-hidden-places.md)).
- Before the public launch: the page "Лични данни" says that originals can show people whom nobody else sees.
- Before the public launch: Ivaylo names who answers for urgent legal reports, and who stands in for them
  ([urgent-legal-reports.md](../procedures/urgent-legal-reports.md)).
- 6.5: when the archive opens (decision D12), search engines may read the pages of its items. Until then those pages
  ask them not to. What a program has read or heard is not in them
  ([ADR 0047](../adr/0047-pages-of-items.md)).
- 5.10: members see all corrections of texts that they have sent. Today they see their last one of the page that they
  are looking at.
- 5.10: the page of an item tells its contributor which names wait for the word of a second person. The answer of the
  server says it already ([ADR 0064](../adr/0064-a-second-person-confirms-a-death.md)).
- 5.10: "Who is second from the left?" A mark in a picture needs a name today. Answers go to the contributor first.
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
