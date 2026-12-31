# 0044. Photographs that somebody else has given

- **Date:** 31 December 2026
- **Decided by:** session, step 5.4
- **Status:** accepted

## Situation

The best photographs lie in drawers of people who will never open an account. A granddaughter, a steward or the
woman at the читалище can bring them. Then two people stand behind one photograph: the one who sends it, and the
one to whom it belongs. The second one has to agree, has to be able to change their mind, and must not become a
name in our database.

## Decision

- **The page asks for whom the photograph is sent**, before it asks whose it is: for the contributor or their
  family, or for somebody else who has asked them.
- **Somebody else agrees once, to everything that they give.** Nobody reads the same text forty times at a kitchen
  table. The text says that the contributor sends the photographs and documents and writes what they know about
  them, that РоднаПамет publishes them, and that the consent can be taken back.
- **It is given like the consent to a photograph** ([ADR 0043](0043-consent-to-a-photograph.md)): aloud or on
  paper, with a slip and a code, on the word of the contributor.
- **We do not ask who they are.** The page calls them "the person who agreed on 21 December at 18:30". The
  contributor knows who that was, and nobody else sees it.
- **The item names the consent.** An empty field means that it is the contributor's own. The database takes only a
  consent that was given to this contributor, for this purpose.
- **A consent can be used for new items for 90 days**, and the page offers the last five. After that
  the person is asked again. If a consent is about nothing by then, it ends by itself.
- **When they take it back, everything that they have given is closed at once**: published items are hidden, those
  on their way become drafts. Only our team can publish such an item again.
- **After that the contributor can send the draft only with another answer**, and whoever looks at it sees that a
  consent to it has ended. "It was mine all along" can be true. A person decides that, not the page.
- **Nobody under 18 can write down such a consent.**

## Alternatives

- _A consent for each photograph._ It says exactly what was given. Forty slips also mean that all of them lie in
  the bin, and with them the way to take anything back.
- _An account that the contributor makes for the other person._ Then somebody else holds the key to it, and we
  hold an address or a telephone number of a person who has never been here.
- _Only a tick "I am allowed to send this"._ The person who owns the photographs would never hear of us, and could
  not take anything back.
- _A field for the name._ It would help the contributor to tell two neighbours apart. The day and the time do that
  well enough.

## What follows

- It says nothing about the people on the photograph. The questions about living people come as for every other
  item, and so do those about the rights.
- A lawyer reads this text together with the others.
- Whoever looks at an item (step 5.7) sees that it was brought for somebody else, and that a consent has ended.
- Recordings are not part of it. Whoever speaks in one agrees to that recording (step 5.6).
