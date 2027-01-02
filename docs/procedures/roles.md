# Giving and taking away a role

What each role may do stands in [access.md](../access.md). This page is for our team and for whoever looks
after the server. Why it works this way is in [ADR 0013](../adr/0013-roles.md).

## The first admin

There is nobody yet who could give this role, so it is given on the server.

1. The person signs up like everybody else, and fills in their profile. Without an age a role counts for
   nothing.
2. On "Моят профил" they add an app for the second step, and keep the recovery codes.
3. On the server: `pnpm worker admin <their e-mail>`. It says what is missing if it cannot do it. At Google it is
   `deploy/google/ask.sh <project> admin <their e-mail>`, and Google's own records keep the address for more than a
   year, so say so to them first.
4. They sign in once more, with both steps. On a device that they signed in before they had the app, the role
   does not count.

The same command helps when no admin is left who can sign in.

## Everybody else

An admin gives and takes roles on the page "За екипа": find the account by e-mail, telephone or number, and
open "Смени ролите". The link to the page stands at the end of one's own profile.

- **Moderators and admins** need the app first, as above. Without it the role cannot be given.
- **A steward** is a steward of one settlement, and is not made one like the others. See below.
- Nobody changes their own roles. That is also why there is always one admin left: the last one has nobody who
  could take the role from them.
- The member hears of it each time, by letter or by text message, with the roles that they have now. Whoever
  did not expect it should write to us: somebody else may have got into an account of our team.
- A role that is taken away counts no more from the next request on. Nobody has to sign out for it.

## Stewards

Whoever wants to look after a town or village applies for it on `/pazitel`, where the page of every place leads, and
writes why. A moderator or an admin accepts or declines on `/ekip/paziteli`, the oldest first. Why it works this way
is in [ADR 0033](../adr/0033-stewards.md).

Before you accept, ask yourself:

1. Does the member say what ties them to the place? They need not live there.
2. How many stewards does the place have? Several are welcome if they want to work together.
3. What name do they want to show on the page? It may be theirs, or something like "внучката на учителката". It may
   not be the name of somebody else, an address, a telephone number or an advertisement. If only the name is wrong,
   decline, say so, and they can apply again.

When you decline, give a reason that you would like to read yourself. The member sees it. Nobody decides about their
own application.

A steward who no longer wants to do it steps down by themselves. When the role has to be taken from somebody, write to
them first, except when they do harm on the page. Then open their profile on `/ekip`: a moderator can take this one
role away too. Older versions of the page can be brought back on `/popravki`.

## Corrections that wait

Both kinds wait on `/popravki`: what members say about a place, and what they correct in the text of a book or document.
Stewards see those of their own places, the team sees all.

A correction of a text shows the lines before and after. Open "Виж страницата" and compare them with the picture. The
old spelling stays as it is printed, and so do the mistakes of the printer. If the same lines have changed in the
meantime, a correction can only be declined; say so, and its writer can send it again. Why it works this way is in
[ADR 0048](../adr/0048-correcting-what-a-program-has-read.md).

## Places that are missing

Members tell us of quarters, huts and vanished villages on `/lipsva-myasto`. A moderator or an admin accepts or
declines on `/ekip/lipsvashti-mesta`, the oldest first. Why it works this way is in
[ADR 0034](../adr/0034-missing-places.md).

Before you accept, ask yourself:

1. Do we have the place already? The page names places that are called alike. The same place under another name counts
   too, so look at the map around the point.
2. Does the member say how it is known? What people there tell each other counts, if they say so.
3. Is it a place where people live or lived? A field, a peak or a street belongs in the history of the town or village.

A place cannot be taken away again on the site. If you are not sure, decline and say what you would like to know. The
member reads it and can tell us of the place again.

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
