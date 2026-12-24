# 0014. We ask for the age in the profile, and keep only the day on which somebody turns 18

- **Date:** 2026-12-22
- **Decided by:** session, step 3.3
- **Status:** accepted

## Situation

Nobody under 14 may have an account (D10), and until 18 a member can not be found, can not be written to by
strangers, and can not publish living people. So we must know something about the age of every member. A date
of birth is also a large part of an ЕГН.

An account begins in four ways: with a letter, with a telephone, with Google and with Apple. The archive will be
free, and it still costs us space for every book that somebody sends.

## Decision

**The age**

- After the first sign-in the page "Моят профил" asks for the name and the birthday. All ways to begin lead to
  that one form.
- From the birthday we compute the day on which somebody turns 18, and forget the rest. When that day comes,
  the worker removes it too. Nothing about the age of a grown-up stays with us.
- Until somebody has filled the form in, they count as a stranger: `may()` allows them only what a visitor may.
- Whoever is under 14 loses the account at once, with everything in it. This happens only while there is no
  profile yet, so nothing that somebody has contributed can go this way.
- Nobody can change their own age later. The form that is sent again changes only the name. A mistake is
  corrected by our team, who talk to the person.

**What everybody may have**

- 5 family trees and 20 GB for photographs, books and recordings. These are numbers in the code, a first guess
  that Ivaylo can change in one line.
- One member can get more of it, for good or until a day. This is data with the name of whoever gave it. A paid
  plan could one day write the same record, and nothing else would change (D9).

## Other options

- **Asking at the sign-up:** Google and Apple do not tell an age, so there would be two forms. A child would
  also learn at once which year to write instead. Here the form is not the first thing to try again.
- **Only a box "I am over 14":** then we would not know who is under 18, and could protect nobody.
- **Keeping the date of birth:** nothing on the site needs it. Whoever wants their birthday in the family tree
  writes it there, where they also choose who sees it.
- **Remembering that a child was here,** so that they can not try again: we would have to keep something about
  exactly the person about whom we may keep nothing.

## Consequences

- We believe what somebody writes, as every site does that asks for no document. A child who writes another
  year gets in. Reports by others are the answer to that (step 5.7).
- An old account that comes from today's site has contributions and no age. So this form does not
  delete it on the spot: it gets 14 days ([ADR 0023](0023-old-accounts.md)).
- The account of a child is deleted without a letter. The page says why, and where to write if the date was
  wrong.
