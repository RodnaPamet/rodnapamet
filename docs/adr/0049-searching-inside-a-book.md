# 0049. Searching inside a book

- **Date:** 1 January 2027
- **Decided by:** session, step 5.5
- **Status:** accepted

## Situation

A book of three hundred pages is of little use if one cannot find the page about one's own family. Most of these
books were printed before 1945, in the old spelling, and a program has read them with mistakes. People type as they
write today, often without capital letters and in one form of a word, while the page has another.

## Decision

- **What one looks for is compared word by word in the spelling of today.** `wordsToFind` in `packages/domain`
  turns a page into its words once, in small letters and without accents. A word of old print whose spelling of
  today nobody can tell for sure stands there in each that it can have, so "бяла" and "бели" find "бѣла" and
  "бѣли".
- **The end of a word may be missing**, so "Елен" finds "Еленски". There is no list of endings yet: step 5.8 brings
  one for the search in the whole archive.
- **Every word has to stand on the page**, in any order. The smallest ones ("в", "от", "се") count only if there is
  nothing else.
- **The words lie beside the text in the database** (`words` of `archive_text` and `text_version`), and the two
  places that write a text write them too. A correction can therefore be found at once, and what it has replaced
  can no longer.
- **A function of the database looks through the pages** (`pages_with_words`), and only of an item that everybody
  may see. It reads the whole book. With 2,000 pages, the most that an item may have, that takes a tenth of a
  second, so there is no index that has to be kept up to date.
- **The extract is made from the text as it was printed**, and shows the place where most of the words stand
  together.
- **The search is on the page of the item.** The reader leads to it, and each result leads to its page in the
  reader. The line under the number of pages says that a program has read the text and that something may be
  missing, or that it is still reading.
- **It is not the search of the site.** What no person has checked stays out of that one and out of search engines
  ([ADR 0046](0046-the-text-of-a-page.md)).

## Rejected

- **The search of PostgreSQL** (`tsvector`): it knows no Bulgarian, and its words cannot have two spellings at one
  place without rules of our own, which are then the larger part of it.
- **Similar words** (`pg_trgm`), to get round the mistakes of the program: in a book they bring more wrong pages
  than right ones. Mistakes are for people to correct ([ADR 0048](0048-correcting-what-a-program-has-read.md)).
- **Sending the whole text to the browser**: a book has more text than all else on the page, and the check whether
  the item is still published would fall away.
- **A search in the reader itself**: on a phone the keyboard covers the page, and the results need the room.
