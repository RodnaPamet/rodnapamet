# 0034. Members tell us of a missing place, and the team gives it a page

- **Date:** 25 December 2026
- **Decided by:** session, step 4.6
- **Status:** accepted

## Situation

Our list has every town and village of the register, the former ones that other sources know, and those abroad
([ADR 0024](0024-the-list-of-places.md), [ADR 0026](0026-places-abroad.md)). No register lists the quarters,
the huts, and the hamlets that people left long ago. Yet that is where many families come from. ADR 0024 kept the
numbers from 30,000 on for them and promised that members would bring them.

## Decision

- **A member tells us of a place that is missing**: its name, what it is, what became of it, the nearest place that
  has a page, and where they know it from. The point and the history are welcome and not needed. Only a place that still
  exists needs a point, because the table of all places demands it of each.
- **The team decides, and not a steward.** A new place belongs to no steward yet. Whoever looks after the village beside
  it would decide about something outside their village.
- **The new place gets the next number from 30,000 on**, and belongs to the municipality of the place beside it. So
  nobody has to know borders, and it works beyond our borders too.
- **Its first version keeps the source.** The page is then like any other: members correct it, the team brings back an
  older version, and it can get a steward.
- **What it is called is ours to say.** The names of the register can only be corrected in the register. A place that
  members added has no other source for its name, so a correction can change it.
- **The team sees up to three places with a like name** beside each one that waits, so that a place does not get a second
  page.
- **A place farther than 50 kilometres from the one beside it is refused at once**, because then one of the two is a
  mistake. So is a name that is not written in Bulgarian letters.
- **A member has at most 20 missing places waiting.**
- **The team is told that the page comes within half an hour**, and gets no link to it. The list of places and the pages
  are kept for a while, so a link would lead to a page that is not there yet.
- **The import leaves these places alone.** It reads its own numbers again and none from 30,000 on.

## Other options

- _Let the page appear at once, and take it off if it is wrong._ Then every visitor could read a name that nobody
  has looked at.
- _Make it a correction of the place beside it._ A correction changes a page that exists. This one makes a new page
  and has other fields.
- _Ask for the municipality._ Most people know the village next to the quarter, and few know to which municipality the
  land belongs today.
- _Bring all local place names from the cadastre agency._ It lists fields, springs and hills as well, and does not say
  where people lived. It can help the team to check a point.

## Consequences

- A name cannot contain a digit, so "Младост 1" gets no page of its own. It is a part of Младост.
- The municipality is wrong if the nearest place lies on the other side of a border. The form asks for the nearest place
  in the same municipality.
- If a place was already there under another name, it cannot be made a part of that one on the site yet. The
  list knows such places (`merged_into`), and the import can do it.
- Whoever of the team told us of a place may decide about it, as with corrections. The audit record shows it.
- A member who is declined reads why on the site. They also get a letter ([ADR 0068](0068-notifications.md)).
- What members told us goes when their profile goes. The page of an accepted place stays, without their name.
