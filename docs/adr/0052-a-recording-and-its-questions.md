# 0052. How somebody tells us about a recording

- **Date:** 1 January 2027
- **Decided by:** session, step 5.6
- **Status:** accepted

## Situation

[ADR 0051](0051-who-speaks-in-a-recording.md) says what we need to know of a recording: what is talked about and
where, who speaks, and where in it each of them agrees. Whoever can tell us that is a grandchild with a telephone,
in the evening, perhaps months after the talk. Nobody remembers at which minute the song begins. They have to
listen while they answer.

## Decision

- **A recording has a page of its own,** beside the one for photographs. It asks the same questions in the same
  way, and shares their code. In between it asks what kind of talk it is, what is talked about, who speaks and who
  agrees.
- **The player stays above every question.** It goes on while somebody answers. "Here begins …" takes the second at
  which it is, so nobody types a time.
- **The page without a recording is a guide.** It can be read before the talk: what to ask the other person first,
  the words of the consent to read aloud, the thirteen questions, a quiet room. A consent that is not in the
  recording is hard to get afterwards. A family that reads this first has it.
- **One player for all files of a recording.** An iPhone plays on by itself only in the element that somebody has
  started. The player shows how loud the recording is at each place, so silence and laughter can be seen. It is
  drawn from the numbers that our worker counts, and no sound is loaded before somebody presses "play".
- **Links to a recording end after five minutes** ([ADR 0040](0040-originals-and-links.md)). A talk is longer than that.
  When the storage refuses to go on, the player asks for a new link once, and continues where it was.
- **Everything about the talk is sent together** after each question. The server keeps it as a whole, so it never
  has a speaker of one version and chapters of another.
- **The slip appears once,** right after the consent was written down, to be copied, photographed or printed. We
  keep only what is needed to recognise its code.

## Alternatives

- _Recording in the browser itself._ The page would have to stay open and the screen lit for an hour, and a lost
  tab loses the talk. The recorder that is on every telephone does it better until our own app does (step 7.3).
- _One long form._ It is what the old app had. On a telephone one does not see the player and the fields at the
  same time.
- _A ready-made player with a wave._ It would have to read the whole file to draw it, or be given the numbers as
  well. What is left then is small enough to be our own, with our words, our keyboard and our new links.
- _Typing times by hand._ It is exact and nobody does it.

## What follows

- Chapters begin at whole seconds. Nobody hears the difference.
- The public page of a recording uses the same player, and comes with a later part of step 5.6.
