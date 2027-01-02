# 0032. Corrections of a page, and its versions

- **Date:** 25 December 2026
- **Decided by:** session, step 4.6
- **Status:** accepted

## Situation

Our lists know what the state, GeoNames and Wikidata know. The people of a village know more: what it was called
before 1934, what the quarter across the river is called, where the vanished hamlet stood. They need a way to
tell us. Whoever looks after the page needs to see who says so and why, and a way back if it was wrong.
The rules of step 3.3 say who may suggest and who decides, but until now there was nothing
to suggest it with.

## Decision

- **Members correct four things**: the names beside the official one, the point on the map, the history with its
  source, and our own Bulgarian name of a place abroad. The official name, the kind, the status and the
  municipality come from the state's register and are corrected there.
- **A correction carries its source.** "How do you know?" has to be answered. Whoever decides sees the answer, and it
  stays beside the version that the page got from it.
- **A member sends the whole page as it should be, and we keep only the differences.** They also send the number of the
  version that they saw. If the page has changed since, they are told so and nothing is lost. A correction that
  waits keeps for each part what it was and what it should be. It is accepted only if that part still says what it
  said then. So two corrections of different names can both be accepted, one after the other.
- **The steward of the place, a moderator or an admin decides**, and gives a reason when declining. The member reads it.
  `may()` is asked inside the transaction that changes the page. A steward gets the same answer for a correction of
  the neighbouring village as for one that never was.
- **Who suggested it is hidden from those who know them.** The team sees the number of the profile, a steward sees
  nobody, and nothing of it is public. A steward often knows the whole village.
- **A version is the whole page as it was then.** The first is kept when there is a second, because most of the 10,330
  pages will never have one. A version is never changed or deleted.
- **Bringing an old version back is one action, and one version more.** The page then says what version 2 said, and
  is version 5. Nothing in between disappears, so this can be undone in the same way.
- **The lists do not take a correction back.** Before every deployment they are read again. For the pages that members have
  corrected, the four parts above come from the page, and the rest from the list. So a village that the state
  renames has its new name at once, also if somebody has corrected its history.
- **Only those who decide see old versions.** Something may have been corrected because it should never have been there.
- **Members suggest on one page for all places**, `/popravka#1847`. It shows what the page of that place says now, and
  they change it there. The number stands behind the `#`, so this is one ready page for everybody, like the other
  pages of members. Below the form are their own corrections of that place, with our answers.
- **The deciding happens on one page too**, `/popravki`. Without a number it lists what waits everywhere (for a
  steward: in their own places). With a number, `/popravki#1847`, it adds the versions of that page, newest first, each
  with what it changed. Bringing one back shows first what would change, and then takes one button.
- **An accepted correction is seen after about an hour at the latest**, and on the page of a settlement after about
  twenty minutes ([ADR 0066](0066-the-archive-of-a-settlement.md)). Ten minutes after a page was made, the next
  visitor still gets it at once while it is made anew. A page that is older than an hour goes to nobody
  (`expireTime` in `next.config.ts`), and what the server keeps of the lists is at most twenty minutes old.

At most 20 corrections of one member wait at a time.

## Other options

- _Everybody edits, and mistakes are taken back afterwards_, as in Wikipedia. It needs many people who watch every
  day. We have none yet, and a wrong page about somebody's village hurts at once.
- _Keep the differences between versions and not the versions._ It takes less room, but every page would have to be put
  together from its beginning, and one faulty difference spoils all that follow. A page takes a few hundred bytes.
- _Accept a correction only if the page is still at the version that the member saw._ Simpler, but a village with an
  eager steward would send people away again and again.
- _Tell Next.js to make the page anew when a correction is accepted._ It tells only the one server that got the
  decision. The others would go on showing the old page, so there has to be a time limit anyway.
- _Show the member's name beside their correction._ It would thank them, and tell everybody who lives where. Whoever wants
  to be named gets a way with the archive (phase 5).

## Consequences

- If the state renames a village that members have corrected, its former name is not added by itself. Somebody has to
  suggest it.
- A name that members gave, and that is the same as a spelling in our lists, replaces that spelling. If the
  correction is taken back, the spelling returns with the next deployment.
- If the database is away, the first visitor of a page that is older than an hour is told that something broke.
  Everybody after them gets the old page for another hour. Pages that show items of the archive are not kept that
  long ([ADR 0066](0066-the-archive-of-a-settlement.md)).
- A version cannot be deleted. When the law demands that something goes for good, the step about removals (phase 5)
  has to do it, with a record of its own.
- What a member suggested is theirs: it is in the copy of their data and goes with their profile. What was accepted
  stays on the page, without a name.
- The audit record names the place of an accepted, a declined and a restored page.
- Photos and recordings of the archive will not have versions of this kind. Trees will: every change of a tree is
  kept with its author (phase 8).
