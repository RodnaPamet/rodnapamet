# 0022. A suspended account can only look, and its member always hears why

- **Date:** 2026-12-22
- **Decided by:** session, step 3.7
- **Status:** accepted; the words of the letter wait for our lawyer

## Situation

Sooner or later somebody will publish what is not theirs, or write to others what nobody should read. Our
team then has to stop them for some time. The Digital Services Act (Regulation (EU) 2022/2065, article 17)
asks every host for a clear statement of reasons, given at the latest when the account is closed. The same
power in the wrong hands takes an archive away from the family that filled it.

## Decision

- **Whoever is suspended has the rights of a visitor.** `may()` says no to everything else, so a new action
  is covered on the day it is written. A role counts for nothing meanwhile, and is there again afterwards.
- **What belongs to the member stays open to them.** They still sign in, take a copy of their data, take a
  consent back, change how they sign in and have the account deleted. These rights come from the GDPR and
  nobody loses them by breaking a rule.
- **There is no suspension without reasons.** The table refuses one that does not say whether the law or our
  rules were broken, how we learned of it and what happened, in 20 to 2,000 characters.
- **The member hears of it in the same transaction,** in a letter or a text message, and reads the reasons
  in their profile: from when, until when, for what, whether somebody reported it, that a person decided it
  and no program, and that they may ask us within six months to look again, or go to court.
- **Nobody who reported something is named.** The page and the letter say only that there was a report. What
  the team writes in the explanation is read by the member, so the rules for the team say it once more.
- **It ends by itself on its day,** or when somebody of our team ends it. The longest with a day is a year.
  One without a day lasts until somebody ends it.
- **Nobody suspends themselves or ends their own suspension,** and the table refuses both. Only an admin
  suspends somebody of our team.
- **A decision is not rewritten.** Whoever was wrong ends it and decides again. Every decision stands in the
  record that nobody can change ([ADR 0021](0021-the-record.md)), without the explanation.
- **It is kept for a year after its end,** so that we can answer whoever complains, and then deleted.

A member who gets or loses a role hears of that in the same way. If somebody else has got into an admin's
account, the people they give power to are the first who notice.

## Other options

- _Sign the member out and refuse their password._ They would lose their data together with the right to
  publish, and would not read why.
- _Close single actions, such as only publishing._ There is nothing to publish yet. Step 5.7 hides single
  items, and that will be the first answer; closing the whole account is the last.
- _Bodies outside the courts that settle such disputes, and a formal complaint system (articles 20 and 21)._
  Small companies are exempt (article 19). We offer the six months of article 20 all the same.
- _Tell the member who decided._ The team is small and lives in the same towns. The record names them for
  the rest of the team, and the member can ask us to look again.

## Consequences

- "The rules of the site" can only be the ground once there are rules. They come with the terms, before the
  first real member. Until then only the law can be.
- Somebody who is suspended may delete their account and make a new one. What a new member sends is reviewed
  before anybody sees it (decision D4), so they gain nothing by it.
- What happens to what a suspended member has already published is decided item by item (step 5.7). It does
  not disappear with the suspension.
- Every new action goes through `may()`. A page that looks at the session alone would let a suspended member
  through; the ratchet R3 refuses an address without an access rule.
