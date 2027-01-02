# 0071. What everybody sees may stay when its contributor leaves, and then belongs to nobody

- **Date:** 2 January 2027
- **Decided by:** session, step 5.10
- **Status:** accepted

## Situation

[ADR 0036](0036-how-items-of-the-archive-are-kept.md) let every item go with the profile of whoever brought it,
until somebody asks them. For a family that is right. For a village it can mean that its only photograph of the old
school goes because somebody no longer wants to get letters from us. Whoever leaves has a right to be forgotten
(Article 17 of the Regulation). They do not have to take the school with them.

## Decision

- **Whoever deletes their profile is asked what becomes of their public items.** The question stands in the last
  dialog, and only if there is something that could stay. Nothing is chosen for them, and without an answer nothing
  is deleted. Whoever asks again within the two weeks can answer anew.
- **Only what everybody sees can stay.** Drafts, items that wait for us and items that are hidden go with the
  profile.
- **An item to which the leaver agreed as a person goes too.** They are in the photograph, they speak in the
  interview, or it was lent with their word. Leaving ends all their consents, and without that consent we may not
  show it.
- **What stays belongs to nobody: to one row in `member` without address, telephone and name,** to which nobody can
  sign in. The member then goes as in [ADR 0017](0017-leaving.md), in the same transaction and with the same test
  that looks for them in every column.
- **With the item stay its files, its places and the people in it, as they were told.** What points to the
  contributor is forgotten: who has vouched for a name, what our team wrote to them about it, and the links that
  they gave to others.
- **The database keeps this by itself.** An item never goes from one member to another. What belongs to nobody
  cannot become a draft again.
- **Our team looks after it from then on.** It can take such an item down, publish it again or remove it, and
  nobody is told. It cannot send it back, and the page of the review says why. If somebody in it takes their
  consent back, it is removed, because nobody is left who could cover them.
- **The list of who has left remembers the choice.** After an older copy of the database has come back, the same
  items go to nobody and the others are removed again.

## Rejected

- **Everything stays without a name.** It is what a library would like, and not what somebody expects who presses
  "delete".
- **Everything goes, and nobody is asked.** It costs the archive what people would gladly have left to it.
- **A question for each item.** Somebody with 200 photographs would answer 200 times. Whoever wants to keep some
  and not others can remove the others first.
- **A contributor who may be empty.** Every rule that says "only its contributor" would need a second case, and one
  that forgets it opens an item to everybody. A row that nobody can be keeps all these rules as they are.
- **Keeping "brought by" with the name, if they want that.** The archive shows nobody who has brought something, so
  there is no name to keep.

## Consequences

- Nobody can correct such an item in the usual way. Corrections to the text of a book go on as before. For the rest
  there is a report to our team, which today can only take it down.
- What the contributor wrote about an item may name themselves. The dialog says that it stays as everybody sees it,
  so they can change it before.
- After a death nothing stays by itself. The family asks for the copy and can bring the items again. If the member
  chose to leave and died meanwhile, their own choice counts.
- If the database is lost, an item that was published after the last backup and before its contributor left is lost
  with it. The same is true of every item.
- **Open:** a lawyer reads the question, and whether whoever made a photograph lets us show it for good with this
  answer.
