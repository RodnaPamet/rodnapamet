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

**How one member gets more space** (added on 2 January 2027)

- Somebody asks us, such as a village library that brings its whole collection. An admin finds the account on
  the team's page, sees how much of the space is taken, and says how much it is from now on: 20 to 2000 GB, for
  good or for up to 3650 days, and why. Nobody gives it to themselves.
- It is not for moderators, because it costs us money every month for years: 2000 GB cost about 37 dollars a
  month ([capacity.md](../capacity.md)).
- What is said last counts, also when it is less. The earlier record gets an end and stays, and the member has
  all of them in the copy of their data. 20 GB means what everybody has, so then there is no new record.
- Nothing is deleted when somebody gets less or when the days are over. They can only bring nothing more until
  there is room again.
- The record of our team says who gave it and why. The database refuses it there without a name and a reason.
- More trees follow with the trees themselves (step 8.1).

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
