# 0048. Correcting what a program has read

- **Date:** 31 December 2026
- **Decided by:** session, step 5.5
- **Status:** accepted

## Situation

A program reads the pages of books and documents and makes mistakes, more in old print than in new
([ADR 0046](0046-the-text-of-a-page.md)). Search, screen readers and whoever quotes a page depend on that text. Members
can correct it, and as with the pages of settlements ([ADR 0032](0032-corrections-and-versions.md)) nothing that somebody has written
may be lost by it.

## Decision

- **What the program has read stays as it is**, as version 1 in `archive_text`. Every version after it is a row of
  `text_version` that nobody changes, not even our own program: its role may only add. The last one is what everybody
  reads.
- **A correction is told by the lines that differ** (`textChanges`), together with the version that its writer had before
  them. So two people can correct different lines of a page at once, and both corrections go in. If they have changed the
  same lines, or one has added lines right beside what the other has changed, the later one is refused, and its writer
  sees the page again as it is now.
- **Members correct only what everybody can see.** Until an item is published, its contributor and our team read what is
  written on it.
- **Who has to wait follows decision D4.** Corrections by those who may decide about the item take effect at once. So do
  those of members whom we trust, except where one of us always looks at a new item as well: living people, recordings,
  documents after 1950, and items that hold the number of a person. Everything else waits for a steward of one of the
  places of the item, or for our team.
- **The contributor of an item gets no right of their own.** Owning a book does not make somebody read its print better,
  and the text is about the book and not about them.
- **"Checked" is a word of its own.** Whoever has compared the whole page with the picture says so, and only then does the
  page count as checked. If somebody else has changed something in the meantime, it does not, because nobody has compared
  that. A correction of one line leaves the rest what the program made of it. Step 5.8 gives only checked texts to the
  search over everything and to search engines.
- **An older version comes back as a new one** that names it. Those who may decide can do that, and they see all versions.
- **The number of a person is refused in every text** (rule G10), also when it stands in the book.
- **When the text goes, all of it goes.** The versions and corrections hang on the text of the page. If something in a
  picture is hidden later, the text is removed and read again, and no older version keeps what has been hidden.
- **Correcting has a page of its own**, `/popravka/tekst#<item>/<page>`, to which the reader leads. The public page of an item
  is the same for everybody and comes from the cache; whether somebody may correct it depends on who asks. Picture and text
  stand side by side, on a telephone one below the other and both in sight, because correcting is comparing.
- **Decisions stand in the record of our team**, with the item and without the text.

## Rejected

- **Writing over the text**: nobody could see what a program has read and what a person has, and one careless member could
  destroy a page.
- **Keeping only the differences and not whole versions**: a page has at most 100,000 letters, and every reader would have
  to put it together again.
- **A lock while somebody types**: people leave a page open for days.
- **Voting on corrections**: at the beginning there are too few readers for any one page.
