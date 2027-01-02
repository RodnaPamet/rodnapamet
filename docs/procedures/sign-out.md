# Signing somebody out

This page is for whoever runs the server. It is about ending sessions of others. Members do it themselves on "Моят
профил", where every device is listed.

## When

- A member has lost a telephone or has left a computer open, and cannot get in to end it.
- It looks as if somebody else is using an account.
- A key of the site, or the server itself, may have been in the wrong hands. Then everybody is signed out.

## Before

1. Make sure who asks, as in [account-recovery.md](account-recovery.md). Do not say whether an address has an
   account to somebody whom you do not know.
2. If the account does harm to others right now, [suspend it](suspension.md). From that moment it can do no more
   than a visitor, also where it is still signed in.

## How

On the server, with the address or the number of the member:

```
pnpm worker sign-out ana@example.org
```

It ends every session of this member and every sign-in that waits for its second step, and says how many
sessions there were. For everybody at once:

```
pnpm worker sign-out everybody
```

At Google this is `deploy/google/ask.sh <name of the project> sign-out everybody`. A single member cannot be signed
out that way, because Google would write the address down and keep it for more than a year. There a new password
by "Забравена тайна дума" ends every session too, and so does [a recovery](account-recovery.md) for whoever cannot
read their mailbox. Suspend the account until then, if somebody else is using it.

## After

- Whoever knows the password can come back at once. So ask the member to choose a new one with "Забравена тайна
  дума" on the same day. That takes away a passkey or an app that is less than 7 days old as well.
- If the member cannot read their mailbox any more, go on with [account-recovery.md](account-recovery.md).
- If a key of the site was stolen, change it first and sign everybody out after that.

## What is written down

The record names the account, the act and the time. It does not name who did it, because the server does not
know: write that down where the team keeps such notes. The member gets no letter from this, so tell them.
