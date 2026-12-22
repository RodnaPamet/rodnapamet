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
| 1.9  | Test bench (part)       | #6           |
| 2.1  | Tokens, fonts, textures | #1           |
| 2.2  | Languages and spelling  | #1, #2       |
| 2.3  | Core components (part)  | #2           |
| 2.4  | Home page (part)        | #2           |

What the steps marked "part" still need:

- 1.9: Stryker, k6 with its generator and the nightly timings come in a second pull request. The planted
  fault for R14 needs a pull request of its own, so it is part of 1H.
- 2.3: the cookie dialog comes with the first thing that needs consent (2.5). The loader and the gallery
  come with the patterns for new sections (2.6).
- 2.4: the e-mail sign-up for the app needs the form with consent of 2.7.
