# 0073. Who was recognised in a picture is told to its contributor first

- **Date:** 2 January 2027
- **Decided by:** session, step 5.10
- **Status:** accepted

## Situation

Whoever brings a photograph of a class of 1931 knows two of the thirty children. Others know the rest: "the second
from the left is my grandmother". Until now only the contributor could write who is where in a picture. The roadmap
asks for answers from others (5.4): they go to the contributor and are public only after approval. An answer names
a person, and whoever gives it may be wrong, or may name somebody who does not want to be found.

## Decision

- **Every member can say who somebody is in a picture that everybody sees.** They tap the place in the first
  picture of the item and write the name, the years if they know them, and how they know it. At most ten such
  answers of one member wait below one item, and fifty altogether.
- **Only people who have died.** The form asks for that, and our team confirms it in the same way as for the people
  whom the contributor names. Somebody who is alive agrees themselves ([ADR
  0043](0043-consent-to-a-photograph.md)), and nobody else can do it for them.
- **The contributor answers first.** They know the picture, and it may be their family. If they say no, the answer
  is deleted. If they say yes, it goes to our team. What they say themselves about their own picture goes there at
  once, so they too can add somebody after it has been published. After 30 days without an answer, or if the
  contributor has left, our team decides without them.
- **One of us says it too, and how they know that the person has died.** Only then everybody reads the name. Nobody
  of our team decides about what they have brought or said themselves, nor about an item of the place that they
  look after as a steward.
- **Whoever has said it stays unknown to the contributor and to everybody.** They read only how it is known: it is
  family, somebody whom they knew, something that they were told, or something written. Our team sees no more than
  that either.
- **Only what waits is kept.** What is right becomes a person of the item like all the others. What is wrong is
  deleted, and so is everything that waits if the item or whoever said it goes.
- **The site has no right to the table.** Who may read an answer depends on who has brought the item and on what
  our team may review. No rule of the database can tell that, so only the code of this one case reads it, and a
  test asks it as every kind of visitor.

## Rejected

- **A comment below the picture.** Everybody would read at once what nobody has checked, and a comment says many
  other things too.
- **Public at once, and corrected later.** A wrong or unwanted name is copied within a day.
- **Only the contributor decides.** They can be wrong too, and two words are the rule for everybody else who has
  died.
- **Only our team decides.** They would have to ask the contributor anyway, who often knows it at once.
- **The name of whoever said it, for the contributor.** It would open a way to write to strangers that nobody has
  agreed to. Whether two members may find each other is the work of phase 10.
- **Keeping what was declined, so that nobody says it again.** It would be a list of names about which we know only
  that they are wrong.

## Consequences

- An answer can take a month and a few days. The form says that it waits, and a notification says how it ended.
- Two members can say the same. Both wait, and whoever decides second declines it.
- If the contributor moves the files of an item in the meantime, the name is taken without its place, because
  places are only in the first picture.
- Whoever says ten wrong names costs the contributor ten taps. The limits above keep that small, and our team can
  suspend an account.
