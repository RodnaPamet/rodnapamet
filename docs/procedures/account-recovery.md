# Giving a member their account back

For the people of our team who answer when somebody writes that they can no longer sign in. Why it works
this way is in [ADR 0012](../adr/0012-accounts-of-our-own.md).

All of it is done on our own pages, by whoever is a moderator or an administrator. "За екипа" has the search for a
member, with the form that begins a recovery. "Изгубени профили" lists every recovery of the last year, with who
did what.

## What the code makes sure of

- One of the team opens a recovery and **another one** approves it. The database refuses the same person for both,
  and it refuses anybody who decides about their own account.
- The account hears of it at once, on every address and telephone that it has or had in the last 7 days. It
  hears again after the approval, and once more when it is done.
- Between approval and end there are **7 days**. In each letter a link leads to a button that stops
  everything, without signing in.
- After a "no" nothing goes on by itself. Another approval is needed, and the 7 days begin again.
- After 30 days an approval counts no more.
- At the end only the new address or telephone opens the account. Every password, passkey, app, recovery code,
  joined profile and open device is gone. We never see or send a password: the member asks for a letter or a
  code like everybody else.
- We keep for a year who opened, approved and ended it, and when.

It does not help against two of the team who deceive together. Nothing but the letters to the member stops them.
That is why "Изгубени профили" shows every recovery to all of the team. Look through the list now and then,
also through the ended ones.

## First: does it need us at all?

| What they write                                                   | What helps                                                                                                                                                               |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Forgot the password                                               | "Забравена тайна дума". The mailbox is enough                                                                                                                            |
| Lost the telephone, and has an e-mail or a passkey in the account | Sign in with that, then change the number in "Начини за вход"                                                                                                            |
| Lost the app for the codes                                        | One of the ten recovery codes                                                                                                                                            |
| Somebody changed the address less than 7 days ago                 | "Забравена тайна дума" with the **old** address gives everything back                                                                                                    |
| Has a new number, and it opens the account of somebody else       | Sign up by e-mail. We do not take the number from an account that has nothing else, because its owner would be locked out for good. It is free once that owner has moved |
| Came back after long, and the site does not accept the name       | A recovery to the same number. Take the check of who they are seriously: somebody else may have the number by now                                                        |
| Lost the mailbox and the telephone, or the app and all codes      | A recovery                                                                                                                                                               |

Whoever lost only the app and its codes gets a recovery to **the same address** that they have now. It takes
the app away and needs the 7 days too, because a thief with the mailbox would write exactly the same letter.

## Opening it

1. Answer the letter, and wait for an answer from the address with which they want to sign in from now on. So we
   know that they can read it. A telephone number that they want to use has to be answered as well: call it.
2. That address or number must not have an account of its own. If it has one, they need another.
3. Find out whether the account is theirs, in one of these ways, and note which:

   | Note            | What it means                                                                                                      |
   | --------------- | ------------------------------------------------------------------------------------------------------------------ |
   | `old_contact`   | They answer from an address or a telephone that the account has                                                    |
   | `knows_account` | They know what only the owner can know: when they joined, on which devices they were, what they have not published |
   | `seen`          | One of us knows them, or has seen and talked to them                                                               |

   What stands on the public pages proves nothing, and relatives know nearly everything else. Ask something new
   if they are quick with an answer.

4. Find the member under "За екипа" and open the account, with "връщане на изгубен профил" as the purpose. It says when
   the account was last used. If somebody was there yesterday, the owner has not lost it.
5. **Never ask for an identity card, and never for an ЕГН.** If somebody sends one, delete the letter and say so.
6. Fill in "Върни изгубен профил" below the member: the new address or number, and what you noted in step 3. It
   sends the first letters at once.

## Approving it

Whoever approves makes sure again, on their own and if possible in another way, and does not take the word of
whoever opened it. A recovery that is only passed on is one that a single person decided.

"Изгубени профили" has the form, behind "Виж". It asks for a reason and opens the account first, so that you
have seen the new address and when the account was last used.

If you have doubts, do not approve. The owner loses a few days. The other way round they lose their account.

## If the member says no

Do not go on just because the first one insists. Write to both sides. Then either drop the recovery, or, if
it is clear that the "no" came from somebody who has only the old mailbox, let somebody approve it again who
did not open it. The account hears of it and has 7 more days. Only one "no" counts by itself, or a thief could
say it for ever. So **before you end it, look in the mailbox of the team** for an answer to the last letter.

## Ending it

After the 7 days one of the team ends it with "Върни профила", and the letter to the new address says how to go on. Tell nobody by
telephone that it is done before that letter has gone out.

If the owner is back meanwhile, or we do not believe the story, drop it with "Откажи връщането". One of the team is enough for that,
because then nothing changes.

## An account of somebody of the team

The same, with others: whoever owns the account neither opens nor approves nor ends it. So it needs two
colleagues.

The way back in does not bring the role back. The rights of our team count only for somebody whose app for the
codes is older than the role, and the recovery took that app away. Once they have a new one, an administrator
gives the role again ([roles.md](roles.md)). The last administrator comes back with the command
`admin <e-mail>` of the worker.
