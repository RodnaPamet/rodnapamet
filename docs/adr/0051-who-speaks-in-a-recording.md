# 0051. Who speaks in a recording, and who agrees to it

- **Date:** 1 January 2027
- **Decided by:** session, step 5.6
- **Status:** accepted

## Situation

An interview is a voice. It names nobody, and still whoever knows this grandmother knows at once that it is she.
What she tells is hers too: her parents, her wedding, what the village said about it. Most of those who will speak
have no account and will never have one. They are recorded at a kitchen table by a grandchild, often where there is
no internet. Some recordings are old, and the one who speaks in them has died. How a consent is kept is decided
([ADR 0016](0016-consent.md)), and so is how it goes with photographs ([ADR
0043](0043-consent-to-a-photograph.md)). Open was whose consent a recording needs, how we know that it was given,
and what everybody reads about the speaker.

## Decision

- **Everybody who speaks is written down, and each of them agrees.** One consent does not count for two voices. A
  recording whose speakers are not all behind it cannot be sent, and the database refuses to publish it.
- **Somebody else agrees aloud in the recording itself, or signs on paper.** For a spoken consent the contributor
  says where in the recording it is, from second to second. Whoever reviews it hears it there. For a photograph the
  word of the contributor is enough, because there is nothing to hear. Here there is.
- **Contributors who speak themselves agree with a tap.** They have an account, so we know who it was.
- **For somebody who has died their family agrees,** with a text of its own that says so. Contributors can do it
  with a tap if it was their own family. A neighbour or a friend asks somebody of the family first. What a speaker
  has said while alive still counts after their death.
- **Everybody reads initials, or age and region.** Which of the two, the speaker chooses. Name and settlement
  appear only with a second consent, which can be taken back alone: then the name goes and the recording stays. The
  year of birth of the living is shown to nobody but the contributor.
- **The text names what people do not think of:** that the voice alone is enough to be recognised, and so is what
  they tell.
- **Nobody hears it before 14 days have passed** since the last of them agreed. Somebody who wakes up at night and
  wishes they had not said it has not been heard by anybody yet. The database counts the days.
- **A consent is about the recording as it was.** If a file is added afterwards, they are asked again.
- **When one of them takes it back, nobody hears the recording any more, at once.** With a slip that needs a code
  and no account. We do not cut their voice out by ourselves: what the others say usually makes no sense without
  it.
- **Whoever speaks is at least 18.** A child cannot judge what stays of their voice in twenty years. Somebody who
  was a child in an old recording and has grown up since can agree.
- **Chapters have a question or a title.** The thirteen questions of the old app stay as they are, by their number,
  so that one can hear what a hundred villages have answered to one of them. Stories keep their kinds.

## Alternatives

- _One consent for the whole recording,_ given by the contributor. It is what the old site did. It makes the one
  who holds the telephone decide about the one who speaks.
- _Only paper._ It proves more than a voice, but there is none at a kitchen table. Whoever wants to can use it.
- _Names for all, and initials for those who ask._ Most people do not ask. What they have not thought of should not
  cost them anything.
- _Publishing at once, with the right to take it back._ What has been heard has been heard.
- _Young speakers with the consent of their parents._ It is allowed from 14 years on. But it is the parents who
  decide then, about a voice that is not theirs. It can be opened later. What has been published cannot be closed
  again in the same way.

## What follows

- A lawyer reads the three texts and the rules for somebody who has died (ЗЗЛД, чл. 25е)
  before the first recording is published.
- The slip needs a telephone number before that too
  ([consent-by-telephone.md](../procedures/consent-by-telephone.md)).
- Muting what somebody says about others comes with a later part of step 5.6. A muted place keeps its length, so
  that chapters and consents stay where they are.
- The texts of the recording are part of the consent, so the written words follow the same rules as the voice.
- The app records without a connection (step 7.3). The consent can be older there than the text on our site, so an
  earlier text counts as well, as long as it says what matters.
