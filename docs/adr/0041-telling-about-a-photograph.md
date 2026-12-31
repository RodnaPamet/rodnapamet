# 0041. How somebody tells us about a photograph

- **Date:** 31 December 2026
- **Decided by:** session, step 5.4
- **Status:** accepted

## Situation

The people who know most about an old photograph are often over seventy, sit at a telephone with a slow connection,
and stop in the middle because somebody is at the door. The archive needs answers that can be searched and that
hold in law. A form with twenty fields gets neither.

## Decision

- **Sending and telling are two pages.** On the first, members choose photographs, say how they belong together
  (each by itself, one album, or the two sides of one photograph) and see them arrive. That makes the drafts. On
  the second they answer questions about one draft, today or next week.
- **One question at a time**, in large letters, each as somebody in the family would ask it: what is in the
  picture, when is it from, where, who is in it, whose is it, and may people recognise somebody who is alive. The
  way back is always open, and nothing but the last step sends anything.
- **Every answer is kept at our side before the next question comes.** The draft is in the database and not in the
  browser. So it survives a closed window and an empty battery, and it goes on at another computer. Without a
  connection the answer stays on the page, and the page says so.
- **An answer always replaces the whole draft.** There is one way to keep a draft, and it says what the draft is
  from now on. What is missing in it is deleted.
- **Dates are written as people say them**: "около 1935", "преди войната", "лятото на 1903 г.". `readDate()` in `packages/domain` turns the words into the notation of the archive (EDTF, [ADR 0036](0036-how-items-of-the-archive-are-kept.md)), and the page shows what we have understood. If the words can mean several times, because there was more than one war, it asks which. If we do not understand them, we keep the words alone. We always keep the words.
- **The computer only reads what is certain.** "Лятото на 1903 г." becomes the year 1903 and not a summer, and "на
  Гергьовден" nothing at all. No language model reads what families write.
- **Whoever is not the contributor hears that there is no such item**, for all of these addresses, also our own
  team. Its view of what waits for review comes with step 5.7.

## Alternatives

- _One long form._ Quicker for somebody who does this every day. Forty photographs of one family are told as one
  album instead.
- _Drafts in the browser._ It would need no server, but it loses everything with the telephone, and two devices
  would never agree.
- _A field for every change._ Smaller requests, but then an answer that gets lost leaves a draft that nobody has
  ever seen.
- _A calendar to choose the date from._ Nobody finds "преди войната" in a calendar.

## Consequences

- A new way of saying a time is one line in `date-words.ts` and one example in `words.test.ts`.
- Two windows with the same draft: the last answer wins. We have not seen a reason to warn about it yet.
- The pages for everybody are not there yet, so nobody but the contributor sees an item before step 5.8.
