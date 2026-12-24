# 0021. What our team opens needs a reason, and nobody can change the record

- **Date:** 2026-12-22
- **Decided by:** session, step 3.7
- **Status:** accepted; how long the record stays waits for our lawyer

## Situation

Our team has to help people who cannot sign in, answer requests about data and look into reports. For that
it needs to see an account: the address, the telephone, the name, how somebody signs in. The same view lets a
curious person look up a neighbour. A rule on paper does not stop that, and nobody would ever notice it.

## Decision

- **An account is found by what its member has told us:** the exact address, the exact telephone or the
  number of the account. There is no search by name and none by a part of an address. The answer says when the
  account was made and which roles it has, and nothing about who the person is.
- **Opening it needs a purpose from a short list and a reason in words.** The table itself refuses an entry
  about an opening that has none. The entry is written before the answer is given, so an answer that nobody
  wrote down does not exist.
- **The reason names a request or an account by its number.** It stays for years, so an address, a mobile
  number or an ЕГН in it is refused. A name in it cannot be recognised by a program; the page will ask to
  leave it out.
- **The rest of the team reads the record:** who, when, which account, for what and why. In it only people
  of our team have names. A second person sees what the first one did.
- **The member sees it too.** The copy of their data says when somebody of our team opened their account and
  for what. It does not say who that was, and not the reason in words, which may speak of somebody else. This
  is what the Court of Justice reads in the right of access (C-579/21, 22 June 2023).
- **Nobody changes or deletes an entry.** No role has the right to change one, and a trigger refuses it also
  to the owner of the tables. The time comes from the clock of the database. The system may only delete an
  entry that is old enough: after five years, or after one year if no person did it. The trigger checks the
  age again.
- **Nobody signs in as a member.** There is no address and no function for that. A test lists the addresses
  for the team and looks at what they answer.

## Other options

- _A search by name, with a reason._ It would show ten people for the one who wrote to us.
- _Let a second person agree before each opening._ With a team this small, help would wait for days. For the
  way back into a lost account, where the harm would be greatest, two people are needed already
  ([ADR 0012](0012-accounts-of-our-own.md)).
- _Chain the entries with hashes, as inflect-compliance does._ It proves a change by somebody who has the
  server and its superuser. Who may, and how that is written down, is decided with the server (step 1.10).
- _Keep the values that were opened._ The record would become the best collection of personal data that we
  have.

## Consequences

- Whoever has the password of the owner of the tables can still take the trigger away, with a command that
  does nothing else. Only migrations run as the owner. The site and the worker do not have that password.
- Every new act of the team needs a name in `ActName` and a word in `copy.tables.audit_log`. The first does
  not compile and the second does not pass its test without it.
- An account that was erased leaves only its number in the record.
