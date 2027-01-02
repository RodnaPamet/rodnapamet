# 0068. What a member hears of, how often, and when not

- **Date:** 2 January 2027
- **Decided by:** session, step 5.9
- **Status:** accepted

## Situation

Until now a member heard of an item only when it was taken down or removed. That it was published, that it came
back with a question, that a file could not be opened, or that a suggestion was accepted stood on the site, for
whoever came to look. Step 5.9 asks for letters with a choice by topic and channel, one click to stop them, a daily
letter, quiet hours, and room for messages on a telephone. Nothing personal may stand in a letter, nobody may hear
of anything twice, and everything except notices about safety can be switched off.

## Decision

- **A notification is written in the same transaction as what it tells of** (`tell()`). So nobody hears of what did
  not happen in the end, and nothing that happens is forgotten. A decision of somebody about their own suggestion
  is no news to them.
- **Two topics.** "Items" are what happens to what a member has brought: published, sent back, a file that cannot
  be opened, hidden after a consent was withdrawn, a corrected text, a draft that ends in two weeks. "Suggestions"
  are our answers to corrections, missing places and requests to look after a place. A member chooses for each
  topic at once, once a day or never.
- **Usually once a day by e-mail.** Most of what happens can wait until the morning, and three items that are
  published in an evening are one letter. Only what a member has chosen is stored, so a better default reaches
  everybody else.
- **Everything that waits goes with the first letter that is due.** "At once" means after ten minutes, because our
  team often decides about several items in a row.
- **Quiet hours are from 21 to 8 in Sofia** until a member says otherwise. They are kept in the time zone of the
  member. We ask again just before a letter is gathered, so a worker that was down in the evening does not wake
  anybody at night.
- **A letter says only how many.** "Published items: 2", without titles, names, places or reasons. Others read a
  mailbox too. The list with the titles is on the site, after signing in.
- **What was seen on the site is not written in a letter any more**, and neither is what a member does not want to
  hear of since. Both are asked when the letter is written. If nothing is left, no letter goes.
- **One letter for what was gathered.** Two workers that gather at once share a lock on the same rows: the second
  finds nothing. The letter has the same number each time it is tried, so a mail server that sends it again after a
  broken connection sends the same letter.
- **Every letter ends with a link that stops all of them, without signing in.** An address that does the same
  stands in the head of the letter as `List-Unsubscribe`, with `List-Unsubscribe-Post`, so that Gmail and others
  show their own button ([RFC 8058](https://www.rfc-editor.org/rfc/rfc8058)). Opening the link changes nothing, because programs that
  look for viruses open every link. The link is signed, does not end, and can do nothing else.
- **Notices about safety and rights are not notifications.** A new device, a changed address, an item that our team
  takes down or removes, a role that was given or taken: these go at once, always, and know no quiet hours
  (`accounts/notices.ts`).
- **An old draft is given up only two weeks after its owner heard of it.** Going on with it starts the year again.
- **The list stays for a year.** Then a notification is deleted, and a week after a letter was made also the note
  about it.
- **Telephones belong to a session.** The address of a telephone for messages is stored with the session on it and
  goes when that ends. Nothing is sent to telephones yet: that comes with the apps in phase 7. A choice for them
  can already be stored.

## Rejected

- **A letter for each thing that happens.** Whoever has brought thirty photographs would get thirty letters in an
  afternoon.
- **The title in the letter.** It makes the letter nicer, and it tells whoever reads the mailbox what a family has
  brought before it is published.
- **A switch for each of the thirteen kinds.** Nobody fills in such a form. Two topics are enough to tell apart
  what somebody waits for.
- **Counting opened letters.** It needs a picture that tells us who reads what, and when.
- **Stopping the letters by only opening the link.** Programs would stop them for people who want them.
- **The news of RodnaPamet as a third topic.** They need a consent of their own ([ADR 0016](0016-consent.md)) and
  are off until somebody asks for them.

## Consequences

- A member without an e-mail address sees the list on the site and gets no letters. A text message for each of them
  would cost money and wake people up.
- Somebody else's item, such as the one whose text a member has corrected, has its title in the list only while
  everybody can see it.
- A new kind of notification needs a topic and its words in both languages. The types ask for them.
- A letter that a mail server has taken and then lost is not sent again. What it told of is still in the list.
