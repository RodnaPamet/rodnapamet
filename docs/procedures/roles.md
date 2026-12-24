# Giving and taking away a role

What each role may do stands in [access.md](../access.md). This page is for our team and for whoever looks
after the server. Why it works this way is in [ADR 0013](../adr/0013-roles.md).

## The first admin

There is nobody yet who could give this role, so it is given on the server.

1. The person signs up like everybody else, and fills in their profile. Without an age a role counts for
   nothing.
2. On "Моят профил" they add an app for the second step, and keep the recovery codes.
3. On the server: `pnpm worker admin <their e-mail>`. It says what is missing if it cannot do it.
4. They sign in once more, with both steps. On a device that they signed in before they had the app, the role
   does not count.

The same command helps when no admin is left who can sign in.

## Everybody else

An admin gives and takes roles on the page "За екипа": find the account by e-mail, telephone or number, and
open "Смени ролите". The link to the page stands at the end of one's own profile.

- **Moderators and admins** need the app first, as above. Without it the role cannot be given.
- **A steward** is a steward of one settlement. For two settlements they get the role twice. The page offers
  this role from step 4.1 on, when there is a catalogue to choose the settlement from.
- Nobody changes their own roles. That is also why there is always one admin left: the last one has nobody who
  could take the role from them.
- The member hears of it each time, by letter or by text message, with the roles that they have now. Whoever
  did not expect it should write to us: somebody else may have got into an account of our team.
- A role that is taken away counts no more from the next request on. Nobody has to sign out for it.

## When somebody of our team changes their app

Their role stops at once, because the site cannot know whether they did it or somebody who has got into their
account.

1. Speak to them in a way that does not go through their account: in person, or by a telephone number that you
   had before.
2. Ask whether they changed the app, and when.
3. If they did, give the role again. It begins anew, and counts for the app that they have now.
4. If they did not, leave the role as it is, and help them as described in
   [account-recovery.md](account-recovery.md).

## What we keep

Who gave a role, to whom and when, and who took it away. The record of a role that has ended is deleted after
a year. The person themselves may see which roles they have and since when, but not who gave them.
