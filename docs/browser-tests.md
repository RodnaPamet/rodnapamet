# Tests in real browsers

The tests in `apps/web/browser` open the finished site in Chromium and WebKit (the engine of Safari),
each as a wide window and as a phone. They answer three questions about every type of page:

| Question                                            | Rule | Limit                                                           |
| --------------------------------------------------- | ---- | --------------------------------------------------------------- |
| Does it still look as Ivaylo approved it?           | R11  | 0.1% of the pixels, and never more than 50                      |
| Does anything keep out people who can not see well? | R10  | Nothing that [axe](https://github.com/dequelabs/axe-core) finds |
| Does it stay light enough for a slow connection?    | R9   | `budgets.json`, in thousands of bytes                           |

The database knows every village, but the archive of a new one is empty. So `plant.ts` first puts a photograph,
a book and a recording into it, with made-up people.

`faults.test.ts` plants a fault for each question and expects it to be found. More files ask about the
pages as a whole:

- `policy.test.ts` plants foreign scripts in every type of page and expects that they do not run, and that
  the page itself needs nothing that its content policy refuses (ADR 0010).
- `patterns.test.ts` asks the same of the samples for new sections (`/obraztsi`), and tries their dialogs
  with the keyboard. Visitors never see the samples, so a second server runs as a test site for them, with
  a password that is made for each run. They have no budget.
- `reading.test.ts` looks for text that the screen or a box cuts off: at 320 points, with 200% zoom, with our
  own large text, and with the longest Bulgarian word in the place of every text. It also compares each
  page with and without JavaScript.
- `headers.test.ts` asks every page, every endpoint, and files, old addresses and mistakes of each kind for
  their security headers. It needs no window, so it runs once and not for every browser.
- `map.test.ts` opens the large map of a page. It asks our own server alone, can be closed with the keyboard, tells
  about the place that somebody touches, and says so when it does not open. Its budget (`large-map` in
  `budgets.json`) also limits how often one picture asks the graphics card to draw something.
- `contact.test.ts` writes to us, once well and once badly.
- `accounts.test.ts` signs up, signs in and changes the ways to do so, with answers that the test gives in the
  place of the server.
- `contributing.test.ts` signs in, sends a photograph for a village and answers every question about it, with a
  keyboard alone or with a finger. The connection breaks twice, and the page is closed in the middle.
- `recording.test.ts` does the same with a talk: reads how one is recorded, sends it, listens, marks where a theme
  begins, writes down who speaks and where in the recording she agrees, and gets her slip.
- `passkeys.test.ts` makes a passkey and signs in with it. The browser believes that a reader for fingers is
  attached, and what comes out of it goes through the checks of our server. Only Chromium offers this.
- `journey.test.ts` opens one page after another without a single error, and breaks a page to see that it
  says so and comes back.

## Running them

```
pnpm db:start          the pages of regions, municipalities and lands come from it
pnpm build
pnpm --filter @rodnapamet/web exec playwright install chromium     once
pnpm test:browser --project chromium-wide --project chromium-phone
```

The automatic checks run them in a container whose browsers and fonts never change. On another
computer, letters can come out slightly different, and then the comparison of pictures fails there
although nothing is wrong. Its answer counts only in the automatic checks.

## When a test fails only in the automatic checks

The page of the job offers "failures-1" to "failures-4" for download: what the browser showed at the moment
each test failed. A test that fails once in a hundred times has found something that also happens to people on
a slow connection. Make it happen each time, for example by holding back the scripts, and correct it then.

## When a page is meant to look different

1. Push the change. The job "Look, accessibility and size in real browsers" fails and offers new
   pictures for download, under a name from "golden-1" to "golden-4" at the bottom of its page. Each has all of
   them.
2. Look at them. If they are right, put them in `apps/web/browser/golden` and push again.
3. The change of a limit then waits for Ivaylo's approval (rule G15).

Pictures are never made on somebody's own computer, because they would differ from those that the
automatic checks make.

## A new type of page

Add it to `PAGES` in `apps/web/browser/site.ts` and to `budgets.json`. Everything else follows. A test
fails while a page of the site is missing there.

When a page gets too heavy, look first at what it shares with the others. Code that two pages use lands in
one file, and both load all of it. `"sideEffects": false` in `packages/domain/package.json` tells the build
that it may leave out whatever nobody uses. That holds as long as no file there does anything when it is
only loaded.

## What is different from a real visit

- Nothing is fetched from other servers. A plain area stands in for each photograph, and films are
  hidden. The budget therefore says nothing about photographs and films. `phone-line.night.ts` looks after
  those every night ([ci.md](ci.md)).
- The clock stands still, and so does everything that moves.
- The cloth and the parchment are plain colours, except in one small picture of each browser. Woven
  cloth makes a picture ten times larger, and this repository keeps every version for ever.
