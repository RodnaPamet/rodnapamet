# Progress

One row per step that has a pull request. Status is not written here: read it from GitHub, for example
`gh api repos/RodnaPamet/rodnapamet/pulls/<number> --jq .state`.

| Step | Title                   | Pull request |
| ---- | ----------------------- | ------------ |
| 1.1  | Monorepo and toolchain  | #1           |
| 1.2  | Continuous integration  | #1           |
| 1.3  | Coverage gate           | #1           |
| 1.4  | Ratchets                | #1           |
| 1.5  | Database                | #1           |
| 1.6  | HTTP kernel, contracts  | #3           |
| 1.7  | Jobs and outbox         | #4           |
| 1.8  | Storage, mail, settings | #5           |
| 1.9  | Test bench              | #6, #7       |
| 1.10 | Staging (part)          | #8           |
| 2.1  | Tokens, fonts, textures | #1           |
| 2.2  | Languages and spelling  | #1, #2       |
| 2.3  | Core components (part)  | #2           |
| 2.4  | Home page (part)        | #2           |
| 2.5  | Pages, old addresses    | #9           |
| 2.6  | New sections (part)     | #10          |

What the steps marked "part" still need:

- 1.9: The planted fault for R14 needs a pull request of its own, so it is part of 1H. Also for 1H: a check
  of how old each locked package is. `minimumReleaseAge` works only while pnpm chooses versions, not for
  a lock file that already names them.
- 1.10: the staging server itself and the way there, once Ivaylo has chosen a company in ADR 0009.
- 2.3: the cookie dialog comes with the first thing that needs consent. Step 2.5 brought none. The loader
  and the gallery come with the patterns for new sections (2.6).
- 2.4: the e-mail sign-up for the app needs the form with consent of 2.7.
- 2.6: the gallery and the three key screens follow in a pull request of their own, because both together
  would be too large to read.

What later steps must not forget:

- 1.10: the page "Лични данни" has to say how long the server's log is kept, once there is a server.
- Every step that keeps something new about a person changes that page in the same pull request. The rules for
  taking part come with the accounts.
- 3.1: pages for people who have signed in need a nonce in their content policy (ADR 0010).
- 3.x to 5.x: the parts for new sections are described in `docs/design/patterns.md`.
- 4.4: the first visit to a page that is made on demand must have its hashes too (ADR 0010).
- 5.x: old addresses of pictures and films (`/images`, `/uploads`, `/video`) get their new places when the
  archive has them. Until then they are "not found".
