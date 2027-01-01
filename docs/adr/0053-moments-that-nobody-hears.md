# 0053. Moments of a recording that others do not hear

- **Date:** 1 January 2027
- **Decided by:** session, step 5.6
- **Status:** accepted

## Situation

Whoever tells of their life tells of others too: a neighbour who drank, a cousin's illness, the grandchildren by
name. Those who speak have agreed ([ADR 0051](0051-who-speaks-in-a-recording.md)). Those they speak of have not,
and often they are alive. The roadmap says that such moments are muted or cut. In a photograph we cover a face in
the copies and leave the original as it is ([ADR 0042](0042-hidden-places.md)). A recording needs the same.

## Decision

- **Muted, not cut.** Where nobody shall hear anything it is silent, and the recording stays as long as it was.
  Chapters, the place of a consent and, later, the lines of a transcript keep their seconds. A listener also
  notices that something is missing, which is honest.
- **The contributor marks the moments in whole seconds,** with the player, after saying that somebody else may be
  talked about. The second in which the silence ends is silent as well. It is a help and no duty: one of us listens
  to everything before it is published (step 5.7), and can mute more.
- **What is wanted and what is done are two columns.** The contributor writes `muted`. The worker makes new copies,
  and only then writes `silenced`. Nobody else is given the file before both say the same, as with the places of a
  picture.
- **The address of a copy names what it lacks.** A copy with silence lies elsewhere than one without, so neither a
  cache nor a second worker can put the wrong one in its place.
- **The numbers of the wave are of the whole recording,** and today only its contributor gets them. They show how
  loud somebody was. Whoever shows them to others has to make them flat in the muted moments.
- **It begins a quarter of a second early.** The sound is silenced in pieces of 1,024 samples, because in some
  kinds of files one piece lasts longer than a second, and the filter switches whole pieces.
- **The original stays whole.** Its contributor can hear it. Our team has to hear it too before the recording is
  published, because the consent may lie in a muted moment. That comes with step 5.7. Everybody else hears only
  copies.
- **The worker no longer reads an original into its memory** to make a copy again. A recording may have 500
  megabytes, so it goes to the disk piece by piece.

## Alternatives

- _Cut the moments out._ Every later second would be a different one, for the chapters, the consents and the
  transcript. Undoing a moment would move them all once more.
- _A tone instead of silence._ It is what television does, and it makes a grandmother sound like a suspect.
- _Mute in the player._ The file itself would still hold every word, and whoever downloads it hears them.
- _Find the names with a program._ It would find some of them. People would trust it, and nobody would listen any
  more.
