# 0058. One of us looks at what is brought, takes it, and says why it comes back

- **Date:** 1 January 2027
- **Decided by:** session, step 5.7
- **Status:** accepted; the wording of the reasons waits for our lawyer

## Situation

Since step 5.3 an item that is sent waits in the state "in review", and nobody could do anything with it. Decision
D4 says which items have to be looked at: all of a new contributor, and always those with people who may be alive,
recordings, children, and documents from after 1950. The law on digital services ([Regulation 2022/2065, Art.
17](https://eur-lex.europa.eu/eli/reg/2022/2065/oj)) asks that whoever is refused learns why.

What waits there is the most private that we have: names of people who live, letters, voices. A queue that
everybody in our team can leaf through would be a place for curiosity, as [ADR 0021](0021-the-record.md) says of
accounts.

## Decision

- **The queue tells little, and opening tells all.** It shows the title, the kind, the place, why an item has to be
  looked at and since when it waits. Everything else can be read only by whoever has taken the item.
- **Taking is written down and lasts 24 hours.** Nobody else can work on the item meanwhile. Whoever takes it again
  gets another 24 hours, and who has no time gives it back. What was taken and forgotten becomes free by itself.
- **Nobody reviews what they have brought themselves,** and a steward nothing from a settlement that they look
  after: they know the people there too well. That nobody decides about their own item is also a condition of the
  tables. So our team needs at least two people.
- **The reasons are worked out again each time,** from the item as it is now (`reviewReasons`). An item that is
  sent back, hidden, or whose consent was taken back is "watched" from then on, and comes back to us even if its
  contributor has become trusted.
- **Each reason brings things to do.** Who publishes ticks each of them: read the words, look at every picture,
  compare the faces with the consents, listen to all of a recording, hear how each speaker agrees. Without one of
  the ticks the server refuses. What was ticked stays beside the decision.
- **The reviewer sees what everybody will see.** They get the copies with covered faces and muted moments, and
  never the original, which can tell where somebody lives. Only of a recording they can hear all of it, or they
  could not hear a consent that is muted.
- **The server checks once more what a person can overlook:** that every consent still stands and that the 14 days
  of a speaker are over. Neither can be ticked away.
- **Sending back needs a reason from a list,** and may have words of our own. "Something else" needs them. The
  contributor reads both, the day, and not who of us has decided. The item is a draft again, with everything in it.
- **We change nothing that a contributor has written.** What should be different we ask for. So nobody finds words
  under their grandmother's picture that they did not write.
- **After five published items a contributor becomes trusted** by itself (D4). If one of us has ever taken that
  from them, only one of us can give it again.

## Rejected

- **Giving each item to somebody at once**: in a team of a few people the item then waits for one who is ill.
- **Showing the original**: nothing in a review needs it, and it is the one file that holds a location.
- **A reason in words only**: then nobody can count what goes wrong most often, and nobody can translate it.
- **Telling the contributor who decided**: they would write to that person instead of objecting, and our team would
  be afraid to refuse.
- **Publishing by a program when it finds nothing wrong**: it cannot tell a neighbour who lives from one who died.

## Consequences

- The pages for our team come in the next part, then removal by two people, and reports by anybody.
- A statement of reasons under Art. 17 also names how to object. That comes with removal, and until then no page is
  open to the public.
- The steward of a settlement sees an item from there once it is published, like everybody.
