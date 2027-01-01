# 0055. What is said in a recording, written down

- **Date:** 1 January 2027
- **Decided by:** session, step 5.6
- **Status:** accepted

## Situation

Somebody who hears badly gets nothing from a recording, and nobody finds the song in the fortieth minute. The
roadmap asks for transcripts that can be typed, imported or generated, that follow the sound, and that can be
searched. Books already have a text for each page, which everybody reads, members correct and our team decides on
([ADR 0046](0046-the-text-of-a-page.md), [ADR 0048](0048-correcting-what-a-program-has-read.md), [ADR
0049](0049-searching-inside-a-book.md)). Two kinds of text would be two of everything.

## Decision

- **Ten minutes of sound are a page.** A recording then has pages with texts, as a book has, and reading,
  searching, correcting, deciding and the history are the same code. A page also stays short enough to compare it
  with what one hears.
- **The contributor keeps one plain text for each file,** with lines such as `2:35 Тя каза нещо.`. A line without a
  time belongs to the one before it. Everybody can write that with a keyboard, and read it without our program. It
  is theirs until they send the recording, and nobody else sees it.
- **Subtitles can be brought.** SubRip and WebVTT become the same lines, and so does a plain text. What made them
  does not matter to us.
- **Times may not go back, and none lies after the end.** Otherwise a line would never be reached while one
  listens. The answer names the line.
- **The pages are written when the recording is published,** together with what makes them possible to search.
  Nobody can correct a text that its contributor may still change.
- **What is muted is not read either.** Every line whose seconds touch a muted moment becomes `[…]`. A line without
  a time of its own goes with the line before it. Rather too much than too little, because a text with one muted
  name in it would undo the silence.
- **If something is muted later, its history goes as well.** The earlier versions and the corrections that wait
  would still hold the words. They are deleted, and the page is made anew from the text that stands there, with the
  corrections it had.
- **If the contributor changes their text, or mutes less, the pages are made from it again,** because only it holds
  the words that were left out. What members have corrected in them is lost. It can happen only while the
  contributor has taken the recording back, and it does not happen if they change something else.
- **Corrections of a recording by trusted members wait, too.** Only a steward of the place or our team change it at
  once. Recordings are always looked at by somebody ([ADR 0051](0051-who-speaks-in-a-recording.md)), and so are the
  words in them.
- **Whoever corrects a page learns which part and which seconds they have to hear,** instead of getting a picture.
  A search says from which second one hears what was found.

## Alternatives

- _A page for each part of the recording._ A part may last twelve hours, and its text has no end.
- _A row for each line._ It would be exact, and correcting two lines into one would be a task for a program of its
  own.
- _Ask for subtitles only._ They are for those who have a program that makes them. A granddaughter who types while
  she listens has none.
- _Show the text before anybody has compared it._ We do that, and say so, as with books. Search engines and the
  search of the whole archive get only what somebody has checked (step 5.8).

## Consequences

- Nobody has to write anything down. A recording without a text stays as it was.
- The text says what people are called. Our team reads it before the recording is published (step 5.7), and
  everybody can say that something does not belong there.
- Texts that a program writes come later in this step. It will write into the same place while the recording is
  still its contributor's, so that they can correct it before anybody else sees it.
