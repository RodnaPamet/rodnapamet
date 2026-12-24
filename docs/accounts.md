# How members sign in

Which ways lead into an account, how strong each one is, how often somebody may try, and for how long they
stay signed in. Why it is so is in [ADR 0012](adr/0012-accounts-of-our-own.md). `apps/web/tests/ways-in.test.ts`
compares this page with the code, so a new way in fails the check until it is written down here.

## The ways in

| Way in                | What it proves                                                                                        | Asks for the second step |
| --------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------ |
| E-mail and password   | Something one knows                                                                                   | Yes                      |
| Code by text message  | That one has the number. The weakest way: numbers can be stolen                                       | Yes                      |
| Google or Apple       | An account there. How that one was opened, we do not ask                                              | Yes                      |
| Passkey               | A device, together with a finger, a face or its code. The strongest way: no other site can ask for it | No, it is both steps     |
| Link of a new account | The mailbox. Works only together with the password                                                    | There is none yet        |

The second step is a code from an authenticator app or a recovery code. Members can turn it on. For our team it
is a condition: without it their roles do not count.

There is no other way in, no account that comes with the site, and no password that we give to anybody. Whoever
has lost everything gets their account back [from two of our team](procedures/account-recovery.md), and signs
in with a new address or number after that.

## How often one may try

Each address of the API that begins a session. "Caller" is the address on the network. "The same" is one e-mail
address or one link, from wherever somebody tries.

| Address                                 | Caller     | The same             |
| --------------------------------------- | ---------- | -------------------- |
| `/api/v1/app-sessions`                  | 60 an hour | 100 an hour, 10 free |
| `/api/v1/app-sessions/second-steps`     | 60 an hour |                      |
| `/api/v1/app-sessions/with-code`        | 60 an hour |                      |
| `/api/v1/phone-codes/confirmations`     | 60 an hour |                      |
| `/api/v1/provider-visits/codes`         | 60 an hour |                      |
| `/api/v1/provider-visits/confirmations` | 20 an hour |                      |
| `/api/v1/sessions`                      | 60 an hour | 100 an hour, 10 free |
| `/api/v1/sessions/passkeys`             | 60 an hour |                      |
| `/api/v1/sessions/second-steps`         | 60 an hour |                      |
| `/api/v1/sign-ups/confirmations`        | 30 an hour | 10 an hour           |

- After the free tries each further one costs a small task. A browser in which the member has signed in before
  counts apart, so a stranger can not shut anybody out.
- A code by text message or letter works once and for 10 minutes, and 5 tries end it.
- The second step takes 5 tries, and 10 wrong codes from the app end it for a day. Recovery codes still work.
- A stranger gets 5 codes a day for one telephone, and the whole site sends 60 an hour.

## Which passwords are refused

- Fewer than 10 characters, or more than 200.
- The 5,000 most used ones that the other rules let through, from the list in
  `packages/core/data/common-passwords.json`.
- Those in which fewer than 6 characters are left without what others would try first: rows of the keyboard,
  repeated and counted characters, parts of the member's own address, and the names of the site: `rodnapamet`,
  `роднапамет`, `родна`, `памет`.
- Those of digits only, such as a telephone number or a date, those with an ЕГН, and those with fewer than 5
  different characters.

Nothing else is asked for, neither capitals nor signs, and no password gets too old.

## How long one stays signed in

|                 | In a browser | In the app |
| --------------- | ------------ | ---------- |
| Without a visit | 30 days      | 90 days    |
| In any case     | 180 days     | 365 days   |

- Many of our members are old and seldom come, so these times are long. That is why everything that could cost
  somebody their account asks for a new sign-in of the last 15 minutes.
- One member has at most 50 sessions. When one more begins, the one that was idle for longest ends.
- A new session ends the one that this browser had before.
- A new password and a new second step end all other sessions. An account that our team gives back, and the
  last day of an account that somebody leaves, end all of them.
- Whoever is suspended stays signed in, to read why, but can do no more than a visitor.
- The member sees every session on "Моят профил" and can end each of them, or all the others. We can do it
  [from the server](procedures/sign-out.md).

## Google and Apple

- They only say who somebody is. The session that follows is ours alone, with the times above.
- We keep no key to anything there. So signing out here does not sign anybody out there, and signing out there
  or losing the account there ends nothing here.
- Nobody comes back signed in without having pressed the button here in the same browser, less than an hour
  before.
- Whoever has Google open on a computer can sign in here without a password. The same person can also open the
  mailbox there and ask us for a new password, so this makes nothing worse. The second step helps against both.
