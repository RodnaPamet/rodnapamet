# 0059. One of us takes down, another one removes

- **Date:** 1 January 2027
- **Decided by:** session, step 5.7
- **Status:** accepted; the wording of the letters waits for our lawyer

## Situation

What we have published can turn out to be wrong: it shows somebody who did not agree, it belongs to somebody
else, or the law forbids it. Then it has to go quickly. But what we remove is gone for good, with its files,
and a contributor may have no other copy. Step 5.7 asks for two people for each removal.
[ADR 0058](0058-who-looks-at-what-is-brought.md) says who looks at what is brought, and left this part open.

## Decision

- **Taking down needs one person and happens at once.** The item goes to "hidden": nobody but its contributor
  and our team sees it. That also works for what still waits for its review, so that nobody sends it again
  meanwhile, and for what is hidden already because a consent has ended.
- **Nobody takes down without reasons.** As for a suspended account ([ADR 0022](0022-suspension.md)): whether
  the law or our rules are broken, how we learned of it, and what is wrong, in 20 to 2,000 characters. The
  contributor reads all of it.
- **Removing needs somebody else.** Whoever has taken an item down cannot remove it; the table refuses it too.
  The second person takes the item like any other review, reads the reasons, and has three ways: remove it,
  send it back to be repaired, or publish it again after the same checks as the first time.
- **Whoever has taken it down may put it back.** That is how they undo a mistake of their own. Only removal
  cannot be undone.
- **New reasons replace the old ones.** Whoever takes down what is down already writes their own, and then it
  is their word that somebody else has to confirm.
- **What we have sent back is always looked at again,** also if it comes from somebody whose items need no
  review. Until now nobody could send a hidden item back for that reason. Now the database lets it happen only
  if the item is marked.
- **The contributor hears of both steps** in a letter or a text message, in the same transaction: what is
  wrong, that a person decided it and no program, whether somebody reported it (never who), and that they may
  ask us within six months to look again, or go to court. The reasons also stand on the page where
  contributors see what they have brought, in a list of their own, because the page of the item closes with
  it.
- **Who may do it:** whoever may review the item. So nobody takes down or removes what they have brought
  themselves, or what belongs to a settlement that they look after.
- **Both steps stand in the record** that nobody can change ([ADR 0021](0021-the-record.md)), without the
  explanation. The reasons are deleted a year after the removal, like those of a suspension.

## Rejected

- **Two people before anything happens**: what hurts somebody would stay open until the second one has time.
- **One person removes, and it can be undone for some days**: then "removed" would not mean removed, neither
  for whoever asked for it nor in our answer to them.
- **Keep the files of what is removed in case we were wrong**: for most removals the point is that we no
  longer have them. Before the second person decides everything is still there. What has to be kept as
  evidence is sealed instead, in a later part.
- **Name the one who decided**: for the same reasons as in ADR 0022.
- **A form for objections on the site**: as with suspensions, an answer to the letter is enough for now. It
  comes with the page for reports if many write.

## Consequences

- A removed item cannot be brought back. If an objection is right, the contributor has to bring it again, and
  the letter says so.
- With a team of one nothing can be removed, only taken down. That one person also cannot publish what they
  have brought themselves (ADR 0058).
- A link to a file that somebody has opened shortly before works for up to five minutes more
  ([ADR 0040](0040-originals-and-links.md)).
