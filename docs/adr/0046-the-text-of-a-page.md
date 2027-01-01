# 0046. The text of a page

- **Date:** 31 December 2026
- **Decided by:** session, step 5.5
- **Status:** accepted

## Situation

A letter, a notebook or a book is a row of pictures ([ADR 0045](0045-the-pages-of-a-book.md)). Whoever cannot see hears
nothing of it, and nobody finds a name in it. A program can read print. But much of what families keep was printed
before 1945, with the letters ѣ and ѫ, and no program that we know has learnt them. And what a program reads can hold
what the contributor has overlooked, such as somebody's ЕГН.

## Decision

- **Tesseract reads, with the data for Bulgarian and nothing beside it**, on our own worker, behind the same lock as the
  other programs. The data for all Cyrillic scripts does not know ѣ and ѫ either, and read our pages no better.
- **It reads our copy of the page**, never the original and never the hidden text of a PDF. What is hidden in the
  picture is therefore not in the text. If somebody hides something more, the text goes away and the page is read again.
- **Old letters come back by rule** (`withOldLetters`). In their place the program reads others, nearly always the same
  ones, where they cannot stand: a large Ъ in the middle of a word is a ѣ, a ж between two consonants a ѫ. The rule
  only applies to a page on which at least one word in twenty ends as nobody writes today.
- **A ЕГН never comes into the database.** A mark stands in its place, and the item goes to one of us before anybody
  else sees it, also when its contributor is trusted.
- **Only documents and books are read**, and only once they are sent. An album holds pictures, and the names on a map
  have no order. A draft may still change.
- **An item waits for its text** before it is published, because the text can be the reason for a review. What the
  program cannot read is a page without text, and holds nothing up.
- **One page after another, and each is written down** (`archive_text`), as with the pictures.
- **Nobody sees these texts yet.** The next parts of 5.5 bring the page of an item and the corrections. There a page says
  that a program has read it and that it can hold mistakes, and search engines do not get it before a person has
  checked it.
- **We measure how well it reads**, on six pages of which we have typed the text (`packages/core/tests/reading`). Each has
  its own limit in `limits.json`, which may only go down.

## What we measured

Tesseract 5.3.4, on 31 December 2026. Of a hundred signs, so many have to be changed, put in or taken out:

| Page                                      | Wrong |
| ----------------------------------------- | ----- |
| Printed today, photographed slightly bent | 0.0   |
| Bakalov, 1917                             | 1.1   |
| Български прѣгледъ, 1899                  | 1.3   |
| Tsonev, 1919                              | 1.5   |
| Zaimov, 1898                              | 2.2   |
| Rakovski, 1867                            | 8.2   |

## Rejected

- **A service that reads pictures**, such as those of the large clouds: private letters would leave our servers, and each
  page would cost money.
- **Teaching a program the old letters ourselves**: that needs thousands of lines that somebody has typed. The
  corrections of our members may become such a set, if they agree to it.
- **Measuring with the collections of others.** We found two with old Bulgarian print, and neither says under which
  licence it may be used.
- **Handwriting.** Tesseract does not know it, and what it makes of a letter by hand is of no use. For those a
  member has to type the text.
- **Reading on the telephone of the contributor**: 20 MB of program and data for each, and we could not trust the answer.

## Consequences

- A page takes about two seconds, so a book of 300 pages is read some ten minutes after its pictures are ready.
- Print in several columns, as in a newspaper, often comes out in the wrong order. The six pages hold none, so the limits
  do not show it.
- Letters by hand come with a text that makes no sense, until a member or one of us corrects or empties it.
- The six texts were typed by a session with the picture beside it. Somebody who reads old Bulgarian should compare them
  once (human proof, open).
