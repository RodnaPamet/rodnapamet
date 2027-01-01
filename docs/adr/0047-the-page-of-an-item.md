# 0047. The page of an item

- **Date:** 31 December 2026
- **Decided by:** session, step 5.5
- **Status:** accepted

## Situation

What families send lies in the archive, and until now nobody but they and our team could see it. A page for everybody
is the point of the archive, and the place where a mistake does most harm: what stands on it cannot be called back
from those who have read it. The table of an item also holds what its contributor told only to our team.

## Decision

- **Its address is `/arhiv/<number of the item>`** and does not change with the title. It tells nothing about the item,
  because it stands in histories and in links that others share.
- **The site reads an item through four functions of the database** and not through its tables
  (`20270102000000_items_for_everybody`). They give what may stand on the page, and only while the item is published. The
  site can therefore not show by mistake what its role never receives: who has brought it, the note about the
  rights, what we know about the author, and whether somebody who is alive can be seen on it.
- **Names go through `redactMentions`**, as if a stranger asked, for everybody, also for the contributor. The page says
  nothing of those whose name is missing, not even that there are any.
- **Hidden is gone at once.** The page is kept for a minute for the sake of speed, but every visit asks the database first
  whether the item is still published. If the database does not answer, nobody sees the page. No browser shows it again without asking, and no cache
  on the way keeps it.
- **Hidden, unknown and not yet published look the same**: the page that says that there is nothing here.
- **A page has a number that counts through the whole item**, also when it holds more than one file. `#p12` leads to it
  and can be shared, and the way back closes the picture.
- **The pictures come from our storage, each by a link of five minutes** (ADR 0040), made when somebody opens the page.
- **The reader is our own** (`Reader` in `packages/ui`): one page or two, and closer in two steps with a button. A mouse
  takes hold of a large picture, and two fingers enlarge it as the browser does everywhere. A photograph stands on the
  page itself, and of a book its cover.
- **What a program has read is shown only when somebody asks for it**, with a line that says where it comes from. It is
  not in the page, so search engines do not get it before a person has checked it ([ADR 0046](0046-the-text-of-a-page.md)).
- **The page says what others may do with an item**, which depends on whose it is. What contributors or their family have
  made, everybody may show and share if they say where it comes from, but not sell. They agree to that when they choose
  that answer in the form.

## Rejected

- **OpenSeadragon and other viewers with tiles**: our largest copy has 2,600 points and needs no tiles, and so most of
  such a script would lie on the page for nothing.
- **A title in the address**: whoever changes a title because it says too much would leave the old one in every link.
- **Rules of the tables that let everybody read published rows**: they open whole rows, and a new column would be public
  from its first day.
- **A line such as "one name is hidden"**: it says that somebody living is in the picture.
