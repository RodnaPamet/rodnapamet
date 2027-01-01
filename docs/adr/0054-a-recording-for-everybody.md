# 0054. A recording for everybody

- **Date:** 1 January 2027
- **Decided by:** session, step 5.6
- **Status:** accepted

## Situation

An interview that is published needs a page. A voice says more about somebody than a photograph does, so most
people who speak have agreed to be heard but not to be named. Many recordings are long, and hardly anybody listens
to an hour from its beginning.

## Decision

- **A recording has the same page and the same address as a photograph or a book** ([ADR
  0047](0047-the-page-of-an-item.md)): `/arhiv/<number of the item>`. Only the part in the middle differs. Hidden
  is gone at once here too.
- **The site reads it through four more functions of the database** (`20270108000000_recordings_for_everybody`):
  the sounds, the kind of interview, the chapters, and those who speak. The function for those who speak tells only
  whether they have agreed to their name, and nothing else about a consent.
- **The names go through `redactSpeakers`, for everybody the same.** Whoever agreed to their name is shown with
  their age and village. All others appear as they chose themselves: with their initials, or with their age and
  region (D13). The moment somebody takes back the consent for the name, the page shows what they had chosen.
- **The relation to the contributor is not shown.** "The grandmother of whoever brought it" would lead to both.
- **The sound comes from our storage by a link of five minutes** (ADR 0040). The page holds an address of our own,
  which makes a link only while the recording is published, and a browser remembers it for four minutes at most.
  The player asks again when a link has become too old.
- **The chapters are a list under the player.** A line plays from its place and is marked while it is heard. The
  questions of an interview are in the words of the form, also on the English page where they are translated.
- **Where it is silent on purpose, the page says so**, but not where or why: see [ADR
  0053](0053-moments-that-nobody-hears.md). The wave is flat there, because the original wave would show that
  somebody speaks, and how long.
- **The reader and the player each come in files of their own** (`apps/web/src/item/later.tsx`), so that a page
  loads only what its item needs. The page of a photograph became smaller by this.
- **Nothing is offered for saving, and no other library gets it.** Most who speak have agreed to this archive only.

## Rejected

- **Starting to play when the page opens**: it frightens people, and a screen reader could not be heard.
- **The whole recording as one file**: a contributor may have recorded in several pieces, and a break between them
  is honest.
- **Hiding a chapter that begins in a silent moment**: what follows would seem to belong to the chapter before it.

## Consequences

- The titles of chapters and the description are free text. Our team reads them before it publishes a recording
  (5.7).
- A voice can still be recognised by those who know it. That is why everybody hears this before they agree ([ADR
  0051](0051-who-speaks-in-a-recording.md)).
- Transcripts come next. They follow the player with the same list of moments.
