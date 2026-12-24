# 0016. A consent is a row that nobody changes, and taking it back is another one

- **Date:** 2026-12-22
- **Decided by:** session, step 3.5
- **Status:** accepted

## Situation

For five things we have to ask first: being found by strangers, publishing a recording, publishing a photo of
somebody alive, news by e-mail, and counting visits. Whoever asks us later "when did I agree to this?" needs an
answer (Article 7 of the GDPR), and whoever changes their mind needs a way that is as easy as saying yes was.
Many of the people in our recordings are old and will never have an account.

## Decision

- **What somebody agreed to is written once.** `consent` holds the purpose, the thing it is about, the version
  and language of the text, when, and how: a tap, a spoken "yes" in the recording, or a signature on paper.
  Taking it back adds a row to `consent_withdrawal`. No role of the database may change
  either. Both go five years after the consent has ended, and the database refuses it any earlier
  ([ADR 0017](0017-leaving.md)).
- **The texts are in `packages/core/messages`, and a version never changes.** A new wording is added behind the
  old one. A test holds a fingerprint of every version. A purpose without a text can not be agreed to: "being
  found" and "counting" get theirs with the steps that need them.
- **Every consent has a way back.** It belongs to a member, or to a slip. A slip has 12 digits, printed or sent
  as a text message. They open what was agreed to and take it back, without an account. We keep only a
  fingerprint of the digits. A telephone to which we send them is forgotten once they are on their way.
- **Taking back means deleting what was there because of it, in the same transaction.** `personal-data.ts` says
  for each table whether its rows depend on a consent, and by which column. It does not compile without an
  answer. The worker looks once an hour for anything left over. So one hour is the longest that anything stays.
- **Whoever says no means every time they said yes.** Two consents of one person for the same purpose and thing
  end together. News go to an address, so there the address decides who is the same person.
- **Nobody is asked twice for the same.** If the consent stands, a second "yes" writes nothing.
- **News to people without an account begin with a letter to them.** Anybody may type an address, so nothing is
  agreed to before the link in that letter is used. The slip of an address is calculated from the address, so
  every later letter carries the same digits, and the link with them needs no second secret. A member sees in
  their account what was agreed to with their address, also before they had the account.

## Other options

- **A column "agreed" beside the profile.** It says what is true now, and not to which words, when and how. It
  has no place for people without an account.
- **Withdrawal by a letter to our team.** It is slower than giving consent was, and the law asks for the
  opposite. The telephone stays as a third way, because a slip gets lost.
- **A cookie dialog bought ready.** It covers one purpose of the five, and sends every visitor to one more
  company.

## Consequences

- The digits are calculated from the id of the slip and `LINK_SECRET`. After that secret changes the old slips
  still work, because only their fingerprints are compared. But we can not print or send such digits again.
- For news a new `LINK_SECRET` means new digits for the same address. The digits of either letter end the news.
- After somebody has left the news, their address is gone but the record of it still has its slip. With the
  address and our secret we can find that record again. That is wanted: it is how we prove that they had agreed.
- 12 digits can be guessed only by trying. All tries together are limited, and one address gets few of them.
- A store outside the database, such as the search index or a cache, does not hear of a deletion there. The
  first of them adds an event for it, with its own consumer.
- Our team takes a consent back for somebody who calls, and says nothing about what else there is:
  [consent-by-telephone.md](../procedures/consent-by-telephone.md).
- **Open, before the first recording (5.6):** a lawyer reads the texts. Ivaylo names a telephone number.
