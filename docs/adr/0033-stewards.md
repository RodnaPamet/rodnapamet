# 0033. Stewards ask to look after a place, and the team decides

- **Date:** 25 December 2026
- **Decided by:** session, step 4.6
- **Status:** accepted

## Situation

A steward (пазител) looks after one town or village. They decide about the corrections of its page, and from
phase 5 on about its archive. [ADR 0013](0013-roles.md) gave the role its place among the others, and an admin could
give it like any other role. But we do not know who in which village wants to do this. The page of every place
says that its archive has no steward yet and that it could be the reader. Then it has to let them say yes.

## Decision

- **Whoever wants to be a steward applies**, and writes why. A moderator or an admin accepts or declines,
  and gives a reason when declining. There is no other way to the role, for our team neither: nobody is made a steward
  of anything without having asked for it.
- **A steward has to be 18**, because from phase 5 on they decide about pictures and recordings of living people.
- **A member has at most three applications waiting, and one for each place.** Whoever was declined may apply again.
- **A place may have several stewards.** The team sees how many it has before it accepts another. Whoever wants to look
  after two places applies twice.
- **The name on the page is one that the steward wrote for this page.** They write it when they apply, or leave it
  empty. The team reads it before it can stand on the page. It is not read from the profile, so a
  profile stays as hidden as before. They take the name off by themselves, at once. To show another one they step down
  and apply again.
- **A steward steps down whenever they want, and the team can take the role back.** Both are in the audit record.
- **The name goes when the role ends.** The table refuses a role that has ended and still has a name.
- **What a steward may do ends at the border of their village.** `may()` compares the settlement of the role with the
  one that the page belongs to. For any other the answer is the same as for a member who is no steward.
- **Nobody decides about their own application**, also not a moderator about theirs. The table refuses it as well.

## Other options

- _The team chooses a steward on the page of a person_, as with the other roles. The role would then begin with
  a letter that somebody did not expect, and the name on the page would be one that they did not write.
- _Show the name from the profile._ That name is kept from others until somebody decides to be found (phase 10). And a
  steward may want to be "внучката на бай Иван".
- _Let the member who applies first become the steward by themselves._ Then whoever is quick decides what stands on the
  page of a village that they may never have seen.
- _Let the present stewards decide about the next one._ A village could close itself up, and nobody outside would notice.
- _Let a steward change the shown name without the team._ It would be the only text on a public page that nobody has
  read before.

## Consequences

- The page of a place is kept for up to an hour, so a name that was taken off can still be seen there that long.
- A member who is declined reads it on the site. A letter about it comes with the letters of step 5.9. The letter about
  a changed role tells whoever was accepted.
- Whoever wants to show another name steps down and applies again. Taking the name off needs nobody.
- What became of an application is deleted a year after the decision, like a role that has ended.
- Who decided is in the audit record and not in the copy of the member's data.
- Reports about a person never go to a steward. The rule has been there since step 3.3, and the reports come with
  step 5.7.
