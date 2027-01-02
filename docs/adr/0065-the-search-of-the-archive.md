# 0065. The search of the archive keeps only what everybody may read

- **Date:** 2 January 2027
- **Decided by:** session, step 5.8
- **Status:** accepted; since [ADR 0072](0072-only-members-look-through-the-whole-archive.md) only members search

## Situation

Whoever visits us wants to find the mill of their village or the wedding of a grandmother among all items, by any
word, and however it is written. An item is spread over many tables, and much of it is not for everybody: names of
people who may be alive, the words of somebody who speaks under two letters, texts that only a program has read. A
search that looks into those tables and hides the rest afterwards gives away by its totals what it hides.

## Decision

- **A table of its own holds the words of what is published**, `archive_entry`. An item is written into it as a
  visitor reads it on its page, by the same function. What the page does not show cannot get in. So everybody may
  read the whole table, and its totals give nothing away. It is the exception from rule R4 that the roadmap names.
- **An entry goes before anything else happens.** When an item is taken down, or somebody says that a person in it
  is alive, the database deletes the entry in the same step. It is written anew by the worker a moment later, if
  there still is something to write.
- **What is found is read again as it is now**, and what is not published any more is left out.
- **Only texts that a person has typed or checked are found.** That is the promise of [ADR
  0048](0048-correcting-what-a-program-has-read.md) and [ADR 0055](0055-what-is-said-in-a-recording.md): a program
  that has read "Иван" where "Иванка" stood leads nobody to a wrong person.
- **Words lose their endings in our own code**, in `packages/domain`, after the light way of J. Savoy. PostgreSQL
  knows no Bulgarian, so it gets only what is left of each word and compares that. The old spelling is folded
  before that, so "хлѣбъ" and "хляб" are one word. The last word may be unfinished.
- **A title counts most**, then people, then places and the description, then texts.
- **Time is searched by decades.** Old photographs rarely have a year. An item has every decade in which it can be
  from, unless these are more than eleven: "before 1912" says so little that nobody finds it by time.
- **Everything is written anew once a month.** A name becomes public when enough years have passed, and a
  settlement gets another name, and nothing in the item changes with it. `index-again` of the worker writes
  everything at once, after a change of the rules for words.
- **The page is the same for everybody, and the browser asks for what is found.** What somebody looks for stands
  behind the "?" of its address. So they can send it to others, and "Back" leads to what they looked for before.

## Rejected

- **A page that our server makes for each search.** It would work without JavaScript. But there are endlessly many
  such addresses, every robot that follows them would cost a page of its own, and none could be kept ready. Whoever
  has no JavaScript can ask us.
- **A search engine of its own, such as Elasticsearch.** It would be a second place with the words of people, to
  run, to back up and to clean. With two million items PostgreSQL answers fast enough, see below.
- **Words in the tables of the items, with the rights of each viewer.** Then a member would find more than a
  visitor, for instance the names in their own items. But every question would have to ask for the rights of every
  item, and a mistake there gives names away.
- **Counting everything.** The exact number of photographs with "село" helps nobody, and takes as long as reading
  them all. We count to a thousand.

## Consequences

Measured with two million entries of about thirty words, on a computer with four processors:

| Question                                        | Takes   |
| ----------------------------------------------- | ------- |
| The newest, also on page 50                     | 5 ms    |
| A word that stands in most items                | 8 ms    |
| A word that stands in one of some hundred items | 40 ms   |
| A settlement, a region, decades, a kind         | 4–20 ms |
| A region together with a word                   | 80 ms   |
| A recording by chance, out of 40,000            | 160 ms  |

- The table and its indexes need 1.1 GB for that. A real entry has more words where a book is in it, so this grows
  with the books.
- **The years that somebody asks for are widened to whole decades.** The page therefore offers decades to choose
  from, and no field for a year.
- **A name typed in Latin letters is found as it sounds** (added in the last part of step 5.8). "Ivanova", "Ivanoff"
  and "Иванова" have the same sound, which is kept beside the words of titles, names, places and descriptions. Long
  texts have only their words, because the sounds would double them. Whoever types in Cyrillic letters is taken at
  their word.
- An item is missing from the search for the moment between its publication and the next round of the worker, and
  as long as the worker stands still. It is on its own page all that time.
- A change of the rules for words needs `index-again` once, or old entries are found by the old rules until their
  month is over.
