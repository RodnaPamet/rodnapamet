# 0013. A role is a record that begins and ends, and counts only with both steps

- **Date:** 2026-12-22
- **Decided by:** session, step 3.3
- **Status:** accepted

## Situation

Members, trusted contributors, stewards of a settlement, moderators and admins may do different things. Some of
it is powerful: reports, consent, private messages that were reported, accounts of others. Whoever gets into the
account of a moderator should not get all of that. A site for families also has members from 14 on, with fewer
rights until they are 18.

## Decision

One table in the code says which role may do what ([access.md](../access.md)). Which roles somebody has is data:
one record per role, with a beginning and an end.

- The answer to "may they?" is a pure function of the age, the roles and the settlement. It is asked again at
  every request, so a role that is taken away counts no more at once.
- Every role adds to what a member may do, and none contains another. The table has one column per role, and a
  test compares it with this page's neighbour, line by line.
- The powers of moderators and admins need a sign-in with both steps, and an app that was there **before** the
  role. A thief who removes the app and adds their own finds an ordinary account.
- Stewards never see reports, requests, consent or waiting items from their own settlement, also when they are
  moderators. In a village everybody knows everybody.
- An age is stored as the day on which somebody turns 18, and only until then. We need no date of birth.
- The first admin is made on the server. No page can do it, and nobody can change their own roles.

## Other options

- **A column "role" on the member:** one role each, no record of who gave it, and stewards of several
  settlements do not fit.
- **Roles that can be composed in the console:** flexible, but then nobody can read what a role may do, and no
  test can check it. Five roles are enough for our team.
- **Roles in the cookie of the session:** saves one question to the database, and a role that was taken away
  would work until the cookie ends.
- **Asking for the second step at every powerful action:** more secure than once per sign-in. The console can
  still add it for the few worst ones.

## Consequences

- Somebody of our team who changes their telephone waits until an admin has spoken to them
  ([roles.md](../procedures/roles.md)). With one admin that means the server. We should have two admins from the
  first day of the console.
- Whoever has the server can make themselves an admin. They have the database anyway.
- A new power is one line in the table, and the test then asks for the page as well.
- Whether something belongs to somebody is not a role. The rules of each table in the database decide that.
