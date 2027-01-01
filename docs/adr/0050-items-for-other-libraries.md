# 0050. Items for other libraries

- **Date:** 1 January 2027
- **Decided by:** session, step 5.5
- **Status:** accepted

## Situation

Libraries and museums have agreed on a way to show each other's pictures and books: IIIF. An item has an address
where a program finds what it is, what one may do with it and where each page lies, in a "manifest". Whoever works
with old books can then look at ours in the viewer that they know, beside those of other libraries. The
roadmap asks for it (step 5.5).

## Decision

- **Every published photograph, album, document, book and map has one manifest** in the form of IIIF Presentation
  3.0, at `/api/v1/archive/items/<id>/manifest`. It is for programs, so the page of the item says nothing of it to
  readers. A link in the head of the page leads there.
- **Nothing with living people has one.** They agreed that we publish a photograph in the archive of their village.
  They did not agree that others show it too, and we could not take it back from there as fast. For such an item
  there is no link, and the address answers as if there were no item. The database decides it (`is_for_libraries`).
- **It says what the page of the item says, and nothing else.** Both are made from the same facts
  (`apps/web/src/item/facts.ts`). That a family has the original, that somebody else has brought it, or that a name
  is left out is said in neither.
- **It is the same for everybody, with both languages in it.** What we write is there in Bulgarian and English. What
  people wrote, such as a title, has no language, because nobody has told us one.
- **Pages of all sites may read it** and the addresses of its pictures (CORS `*`), also an answer that says no. Only
  what is the same for everybody is open in this way, and the browser sends no cookies with such a question.
- **The pictures are our copies**, never the originals, and their addresses ask each time whether the item is still
  published. Once an item is hidden, its manifest is gone within a minute, and its pictures as soon as their links
  end ([ADR 0040](0040-originals-and-links.md)).
- **What one may do with an item** stands there in words, which a viewer has to show, and as one of the addresses
  that libraries use for it: the Public Domain Mark, or a statement of rightsstatements.org. These begin with
  `http`, as IIIF wants it.
- **A manifest has at most 10,000 pages.** A longer item has none. A book of 120 pages needs 133 kB before it is
  packed, a photograph 5 kB.

Both examples of the tests, a photograph and a book, were checked with the official schema of IIIF.

## Rejected

- **The Image API of IIIF**, with which a viewer asks for any part of a picture in any size: it needs a server that
  cuts pictures all day. The largest copy, 2600 pixels long, is enough to read a page.
- **The text of the pages and the search** as services of IIIF: what a program has read is full of mistakes, and
  others would show it without saying so. It can follow for texts that somebody has checked.
- **A button with the sign of IIIF on the page**: almost none of our readers know it.
- **A list of all items for other libraries**: it belongs to the search over the whole archive (step 5.8).
