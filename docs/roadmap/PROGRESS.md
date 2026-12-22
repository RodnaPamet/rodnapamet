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
| 3.7  | Team's console (part)   | #40, #41        |

What the steps marked "part" still need:

- 1.9: The planted fault for R14 needs a pull request of its own, so it is part of 1H. Also for 1H: a check
  of how old each locked package is. `minimumReleaseAge` works only while pnpm chooses versions, not for
  a lock file that already names them.
- 1.10: Ivaylo makes the test site with the command in [deploy.md](../deploy.md). After the letter company is
  chosen it gets a worker and storage for files.
- 2.3: the cookie dialog comes with the first thing that needs consent. Step 2.5 brought none.
- 2H: VoiceOver, TalkBack and the keyboard, each tried by a person: [2H.md](../hardening/2H.md).
- 3.1: the buttons for Google and Apple, once there are keys for both (`docs/settings.md`). The old form also
  asked for a name: that is now the first question of the page "Моят профил".
- 2.7: the proof on staging follows with 1.10.

What later steps must not forget:

- Before the first real member: a company that sends the codes by text message, chosen by Ivaylo and named on
  the page "Лични данни" (ADR 0012).
- 3.7: the console asks `may()` for every action in [access.md](../access.md). It also gives one member more
  trees or space (`extra_allowance`, and the page "Лични данни" then says so), and corrects a wrong age.
- Before the first real member: the terms, with the rules of the site. Until then our team can suspend an
  account only for breaking the law ([ADR 0022](../adr/0022-suspension.md)).
- 3.8: an old account has contributions and no age. The form must not delete it when it says "under 14"
  ([ADR 0014](../adr/0014-age-and-allowances.md)).
- 4.1: the settlement of a steward (`role_grant.settlement`) points at nothing until there is a catalogue.
- 1.10: the page "Лични данни" has to say how long the server's log is kept, once there is a server.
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
- 3.7: the console opens, approves and ends the recovery of an account, as `docs/procedures/account-recovery.md`
  says, and shows when an account was last used. Until then our team can help nobody who has lost every way in.
- 3.7: our team extends and closes requests about data in the console (`extendRequest`, `closeRequest`), as
  [data-requests.md](../procedures/data-requests.md) says. Whoever has no e-mail address needs our postal
  address for a request, and it is not on the site yet.
- 3.7: the console reports a death and makes the copy for the family (`reportDeath`, `copyForHeirs`). Before it
  closes a request it shows whether that copy was made and who else asks about the same person, because the
  account goes with the answer.
- 8.1: who takes over the trees of somebody who has died, and what of them the heirs get
  ([ADR 0020](../adr/0020-deceased.md)).
- 5.1: when members have files, the copy of their data becomes a job of the worker with an archive.
- 3.8: the ids of accounts from the old site are calculated from their old ids, so that a second import meets
  the list of who has left ([ADR 0017](../adr/0017-leaving.md)).
- 6.3: when there are backups, "Данни в профила ти" says how long somebody who has left is still in them, and
  [restore.md](../procedures/restore.md) gets the commands. The bucket with the files is not taken back to an
  older state together with the database.
- 8.x: the first history that keeps values about people encrypts them with a key per person.
- 3.7: our team takes a consent back for somebody who calls (`takeBackByTelephone`), and finds it without the
  slip. The number to call has to be named.
- 5.7: lists for our team about people in trees and in the archive go through `redact()` too. What it opens
  beyond that needs a reason, as an account does ([ADR 0021](../adr/0021-the-record.md)).
- 5.4, 5.6 and 7.3: the form for a photo or an interview calls `recordConsents`, shows or prints the slip, and
  "Лични данни" then says what we keep about people without an account.
- 3H: the leak crawler can use `syntheticTree()` for its families, and measures how long an answer about a
  hidden person takes.
- 3.x and later: a page for members is the same for everybody and asks the API for what is personal
  (ADR 0010).
- 3.x to 5.x: the parts for new sections are described in `docs/design/patterns.md`. A sample that has become
  a real page leaves `apps/web/src/patterns`.
- 4.4: the first visit to a page that is made on demand must have its hashes too (ADR 0010).
- Before the first letter with news: a way out in one click that mail programs know, and one letter for each
  address, also if a member has asked for the news twice ([ADR 0016](../adr/0016-consent.md)).
- 5.x: old addresses of pictures and films (`/images`, `/uploads`, `/video`) get their new places when the
  archive has them. Until then they are "not found".
- 5.x: a source proves a death only once one of us has looked at the item in the archive.
- 5.7: a report "this person is alive" writes the doubt `reported_alive` at once, before the review.
- 8.1: the database refuses a second link between the same child and parent, ids are random, and version, size
  and pages of an answer are made from what `redactTree()` returns. It needs the whole tree in memory.
- 8.3: more than two parents may tell of an adoption. To be decided with the page for relatives. What a living
  person allows their relatives to see is a new part of the context of `redact()`.
- 8.4: a record that does not fit its relatives gets the doubt `unlikely` when it is saved.
- 10.3: the former name of somebody deceased is shown to relatives and to nobody else.
- 7.x: passkeys in the app need two files on our site that name it, and an answer from Android names the app
  instead of the site (ADR 0012).
