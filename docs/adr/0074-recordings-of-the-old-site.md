# 0074. Recordings of the old site come as private drafts of whoever made them

- **Date:** 2 January 2027
- **Decided by:** session, step 5.11
- **Status:** accepted; the report of the real recordings waits for Ivaylo

## Situation

The app of 2021 recorded interviews and sent them to the old site. Its table `videos` says of each one who sent it,
who speaks and how old they are, the village as the app's list wrote it, a description, and when it arrived. Most
of the files are films. This site plays interviews as sound (decision D15), and it publishes nobody without their
consent ([ADR 0051](0051-who-speaks-in-a-recording.md)).

Nobody has given us any evidence that those who speak have agreed. The old site has a mark for "approved", which
says at most that the team there had looked at a recording. It says nothing about what the speaker was asked.

Neither the table nor the files have reached us yet. Everything here is tried with made-up recordings.

## Decision

- **One command, `pnpm worker old-recordings <folder>`,** reads the table as phpMyAdmin exports it, a list of
  checksums that was made on the old server, and the files beside them. It only says what it would do, until
  somebody adds `--write`. Its report names the ids that the recordings had on the old site, never a person or a
  place.
- **Every recording comes as a draft of whoever sent it, and only they see it.** The import writes no consent, in
  no case. Its contributor adds what is missing and asks those who speak, in the same form as for a new recording,
  and then sends it to the team. That is stricter than the plan, which wanted this only where evidence is missing.
  The database refuses our programs any other state for an item that they add.
- **The old account decides whose it is** ([ADR 0023](0023-old-accounts.md)). The accounts are brought first.
  Without one the recording stays behind and is listed.
- **The ids are calculated from the old one,** as with the accounts. So the second import finds what the first has
  brought and leaves it alone, also if its member has changed it since. What was removed here, or belongs to
  somebody who has left, stays away, also after an old copy of the database has come back.
- **A file comes only if its checksum is the one from the old server.** Then it goes the way of every file that
  members send: into the store for files that nobody has looked at, through the virus scanner and the converters,
  which have no network.
- **A film is kept as it is, and only its contributor can have it.** Of it we make the sound, and that is all that
  anybody else ever gets. Nobody can send us a film: the database allows one only for files that carry the mark of
  the import.
- **That mark, `brought_at`, stands on the file.** What carries it does not count against the space or the number
  of drafts that a member may have, and the cleaning that gives up old drafts leaves it alone, because its owner
  may never have looked in. Only our own programs can write it.
- **The place is taken only if exactly one fits.** The app wrote kind, village, municipality and region in one
  line. A place is found under its name of today or an older one. If none or several fit, the draft has no place,
  the report lists it, and its contributor chooses.
- **The day is the one on which the old site received it.** The app sent recordings on the spot or soon after, and
  no better day exists. Its contributor can correct it.
- **A recording of somebody under 18 stays behind.** Here only adults speak in an interview. A person has to look
  at it.
- **The name of who speaks is kept where such names belong, and not in the title.** Titles are for everybody, and
  this person was never asked.

## Rejected

- _Publishing what the old site had published._ It would fill the villages on the first day. But nobody can show us
  what the speakers were told in 2021, and a recording that has been heard by everybody cannot be taken back.
- _Believing the old mark "approved"._ It tells us what the team thought of a recording, not what the speaker said.
- _Keeping only the sound._ It would save most of the space. The film is the only one of its kind, and D15 says
  that it is not deleted.
- _One account of the site that holds all of them._ Then our team would have to ask hundreds of people whom it does
  not know. Those who recorded their grandmother can simply go to her.
- _Guessing the nearest village where two have the same name._ Four pairs share name, kind and municipality. A
  wrong village is harder to find later than a missing one.

## Consequences

- On the day of the change no old recording can be heard by visitors. Each one returns when its contributor has
  finished it. Whether we write to them is open since [ADR 0023](0023-old-accounts.md), and matters more now.
- Recordings of accounts that do not come over stay on the old server. Before it is switched off somebody has to
  decide about what the report lists.
- Films take much more space than sounds. How much is known once the real files are here.
- The import reads each file twice, once for its checksum and once to send it. It can be stopped at any time and
  started again. A file without a draft is cleaned away after an hour.
- **Open, for Ivaylo:** the table `videos` and its files, any evidence of consent, and the word on the report of
  the real import. If there is evidence, recording it is a change of its own.
