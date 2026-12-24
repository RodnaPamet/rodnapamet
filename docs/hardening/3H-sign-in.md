# 3H. Sign-in and sessions, point by point

What the [Application Security Verification Standard of
OWASP](https://github.com/OWASP/ASVS/tree/v5.0.0/5.0/en), edition 5.0.0, asks at level 2 of
[sign-in](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md) (chapter 6) and of
[sessions](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md) (chapter 7), and what
shows that we do it. Level 2 includes level 1; together they are 53 points. We tell them in our own words; the
number leads to the exact ones.

`tooling/ratchets/tests/proofs.test.ts` fails when a point is missing, or when a test that is named here is gone
or has another name. "…" in a name stands for a part that changes.

We do something else at 6.2.3, 6.2.5, 6.2.8, 6.3.3, 6.4.2, 6.5.5, 7.4.3 and 7.5.2. Each of them says so with
**Differs.** and why. [Whether that is right](3H.md#human-proof) is for a person to say.

## 6.1 What is written down

- **6.1.1** It is written down [how often one may try](../accounts.md#how-often-one-may-try), and that nobody
  can shut a member out by trying on purpose. Proof: `ways-in.test.ts` “names every address that begins a
  session, and how often one may try there”; `web/tests/accounts.test.ts` “can not shut a member out by guessing
  the password”, “can not keep a member out who has used this browser before”.
- **6.1.2** The words that a password can not lean on [are listed](../accounts.md#which-passwords-are-refused).
  Proof: `ways-in.test.ts` “names the words that a password can not lean on”.
- **6.1.3** [All ways in](../accounts.md#the-ways-in) are listed, each with how strong it is. Proof:
  `ways-in.test.ts` “names every address that begins a session, and how often one may try there”.

## 6.2 Passwords

- **6.2.1** At least 10 characters; the standard asks for 8. Proof: `src/accounts.test.ts` “is refused with %s”.
- **6.2.2** Members can change their password. Proof: `accounts/own-account.test.ts` “signs out all devices but
  this one, and is told in a letter”; `web/tests/accounts.test.ts` “can be another password, and only this
  device stays signed in”.
- **6.2.3** A change should ask for the old password. **Differs.** Ours asks for a sign-in of the last 15
  minutes, because members who came with a telephone, Google or Apple have no password. Proof:
  `accounts/own-account.test.ts` “needs a new session”; `web/tests/accounts.test.ts` “changes only soon after
  signing in”.
- **6.2.4** The most used passwords are refused: 5,000 that our other rules let through, where the standard asks
  for 3,000. Proof: `common-passwords.test.ts` “has five thousand that nothing else would refuse”, “refuses each
  of them, also in capitals, and no other”.
- **6.2.5** Any mixture of characters is welcome, and none is asked for. **Differs.** Two mixtures are refused
  because they are guessed soon: digits only, and fewer than 5 different characters. Proof:
  `accounts/password.test.ts` “a password that says little”.
- **6.2.6** The field hides what is typed. Proof: `Account.test.tsx` “helps programs that keep passwords”.
- **6.2.7** Pasting works, and programs that keep passwords fill the field. Proof: `Account.test.tsx` “helps
  programs that keep passwords”.
- **6.2.8** A password counts exactly as it was typed, with its spaces and capitals, and nothing is cut off.
  **Differs.** Keyboards write some letters in two ways; both count as the same. And of a password from the old
  site only the first 72 bytes count, until its member signs in here for the first time. Proof:
  `src/accounts.test.ts` “has its address in small letters, and its password exactly as it was typed”;
  `hash.test.ts` “knows the password again, and no other”, “takes one letter for the same, however the keyboard
  has typed it”.
- **6.2.9** Up to 200 characters; the standard asks for 64. Proof: `src/accounts.test.ts` “may have %i
  characters”.
- **6.2.10** No password gets too old. Proof: `sign-in.test.ts` “works with the same password for as long as its
  member likes”.
- **6.2.11** Parts of the member's address and the names of the site do not count. Proof:
  `accounts/password.test.ts` “depends on whose it is”, “a password that others would soon try”.
- **6.2.12** A new password is compared with a list from real thefts, the same as at 6.2.4. We ask no other
  company about it. Proof: `common-passwords.test.ts` “refuses each of them, also in capitals, and no other”;
  `new-password.test.ts` “is refused when others would soon find it, and the link still works”;
  `accounts/own-account.test.ts` “is refused when others would soon find it”.

## 6.3 Signing in

- **6.3.1** Lists of stolen passwords and guessing get nowhere: we count for each caller and for each address,
  and then ask the browser for a task that takes work. Proof: `web/tests/accounts.test.ts` “can not go on trying
  one address from many places”, “hears the same about an address with an account and one without”;
  `kernel.test.ts` “asks for a task when it was too often, and then goes on”.
- **6.3.2** No account comes with the site. Proof: `every-table.test.ts` “leave every table empty, so no account
  comes with the site”.
- **6.3.3** Two proofs, not one. **Differs.** Members choose whether they want a second step, because many are
  old and would lose their account more often than somebody would steal it. For our team it is a condition. A
  passkey is both proofs at once. Proof: `accounts/second-step.test.ts` “begins the session, for which the
  password alone is not enough”, “comes after a code by phone, and after Google and its code by letter”;
  `core/tests/staff.test.ts` “takes nobody into our team who has no app”, “counts after a code of the app, and
  after a passkey”; `passkey.test.ts` “stands for both steps”.
- **6.3.4** There is no way in that is not written down, and each asks for the second step. Proof:
  `ways-in.test.ts` “names every address that begins a session, and how often one may try there”.

## 6.4 Forgotten and lost

- **6.4.1** We give nobody a password. The link that opens an account is random, works once and for a day, and
  only with the password that its owner chose. The one for a new password works for an hour. Proof:
  `sign-up.test.ts` “works for a day”, “works once also when it is used twice in the same moment”, “opens
  nothing without the password that was chosen, and still works afterwards”; `new-password.test.ts` “can be set
  for an hour”, “can be set once with all the links that were sent”.
- **6.4.2** No hints and no secret questions. **Differs.** Whoever signs in by telephone after 90 days without a
  visit is also asked for their name, because the number may belong to somebody else by now. The name comes on
  top of the code and never replaces it. Proof: `old-number.test.ts` “may have gone to somebody else, so we ask,
  and the code still works for the answer”, “can guess a few times at most, with however many codes”.
- **6.4.3** A new password does not get around the second step. Proof: `accounts/second-step.test.ts` “gets no
  new tries by a new password”; `own-second-step.test.ts` “by letter leaves an app that was there for a week”,
  “by letter takes away an app that somebody else may have added”.
- **6.4.4** Whoever has lost the second step has to show who they are: two of our team and a week, and the
  account hears of it on every address and telephone that it has. Proof: `tests/accounts/recovery.test.ts`
  “cannot give an account away alone”, “leads to a new address after two people and a week”, “hears of it and
  stops it with one button”.

## 6.5 Codes

- **6.5.1** Every code works once. Proof: `phone-code.test.ts` “works once, also when it is used twice in the
  same moment”; `accounts/second-step.test.ts` “works once, also when it is used twice in the same moment”,
  “works once in the same moment too”; `passkey.test.ts` “answers the same question again, or an older one”.
- **6.5.2** Recovery codes are kept like passwords, with argon2id and a random salt. The ten of one member share
  their salt, so that one calculation finds the right one. Proof: `hash.test.ts` “are found with one
  calculation, because they share their salt”, “have another salt each time”.
- **6.5.3** Codes and links come from the random numbers of the system, or from a key that only the server
  knows. `Math.random` is refused in our code. Proof: `layers.test.ts` “comes from the system, whose numbers
  nobody can guess”; `accounts/tokens.test.ts` “cannot be guessed and goes into a cookie as it is”, “is hardly
  ever the same twice”.
- **6.5.4** A code has six digits or more. Proof: `accounts/tokens.test.ts` “has six digits, also when it begins
  with zeros”.
- **6.5.5** Codes by letter and by telephone work for 10 minutes. **Differs.** A code of the app counts half a
  minute before and after its own, 90 seconds in all and not 30, because clocks differ and people type slowly.
  Proof: `phone-code.test.ts` “works for … minutes”; `accounts/own-account.test.ts` “works for ten minutes,
  once, and for nobody else”; `app-code.test.ts` “is right for half a minute before and after its own”.

## 6.6 Codes by telephone

- **6.6.1** A number belongs to an account only after a code that went there has come back. Whoever turns on the
  second step reads that a number can be stolen, and an app or a passkey can take its place. Proof:
  `phone-code.test.ts` “opens an account for a new number, without an address or a password”; `WaysIn.test.tsx`
  “begins with a picture, a link and a key for the app”.
- **6.6.2** A code belongs to the question for which it was sent, and to its number. Proof: `phone-code.test.ts`
  “is good for its own number only”, “learns nothing about a wish that does not exist”;
  `accounts/tokens.test.ts` “is right for the telephone that waits for it”.
- **6.6.3** Five tries for a code, and five codes a day for a number. Proof: `phone-code.test.ts` “may be wrong
  a few times”, “gets nothing after that, not even with the right one”; `accounts/own-account.test.ts` “can be
  typed five times”; `web/tests/accounts.test.ts` “can not keep one telephone ringing, however its number is
  written”, “can not spend all our money, from many places and for many telephones”.

## 6.8 Google and Apple

- **6.8.1** The same number at Google and at Apple is two people. Proof: `visit.test.ts` “is somebody else at
  Apple than whoever has the same number at Google”, “comes to the same account the next time, also with another
  address”.
- **6.8.2** An answer without a signature, or with that of somebody else, is refused. Proof:
  `core/tests/providers.test.ts` “is not believed if somebody else has signed the answer”, “is not believed if
  the answer is signed by %s”.
- **6.8.3** This point is about SAML, another way to ask a provider. No test: we do not use it.
- **6.8.4** We expect nothing of how somebody signed in there, so there is nothing to compare: our own second
  step comes after it. Proof: `accounts/second-step.test.ts` “comes after a code by phone, and after Google and
  its code by letter”.

## 7.1 What is written down

- **7.1.1** It is written down [how long one stays signed in](../accounts.md#how-long-one-stays-signed-in), and
  why so long. Proof: `ways-in.test.ts` “says how long one stays signed in, and on how many devices”.
- **7.1.2** So is on how many devices, and what happens to one more. Proof: `ways-in.test.ts` “says how long one
  stays signed in, and on how many devices”; `sign-in.test.ts` “makes room for one more device where somebody
  has too many”.
- **7.1.3** So is [what a session here has to do with one at Google or Apple](../accounts.md#google-and-apple):
  nothing. No test: this point asks for the text only.

## 7.2 The session

- **7.2.1** The server looks up every session in the database. Proof: `db/tests/sessions.test.ts` “tells whose
  it is, only to whoever has its token”; `kernel.test.ts` “is passed on to the handler, with the session”.
- **7.2.2** Each session has a token of its own, made when it begins. Proof: `accounts/tokens.test.ts` “cannot
  be guessed and goes into a cookie as it is”.
- **7.2.3** The token has 256 random bits; the standard asks for 128. Proof: `accounts/tokens.test.ts` “cannot
  be guessed and goes into a cookie as it is”, “is kept as a hash that does not lead back”.
- **7.2.4** Every sign-in gives a new token and ends the session that this browser had. Proof: `sign-in.test.ts`
  “ends the session that this browser had before”; `accounts/second-step.test.ts` “ends the session that this
  browser had before”; `passkey.test.ts` “ends the session that this browser had before”;
  `web/tests/accounts.test.ts` “leaves no session behind when somebody else signs in with the same browser”.

## 7.3 Its end by itself

- **7.3.1** A session that nobody uses ends. Proof: `db/tests/sessions.test.ts` “ends when nobody uses it”.
- **7.3.2** One that is used ends too, after the longest time. Proof: `db/tests/sessions.test.ts` “lasts for as
  long as it is used, up to its end”; `accounts/session.test.ts` “lets nobody stay for longer than the longest
  time”.

## 7.4 Its end by somebody

- **7.4.1** Whoever signs out is out at once, on the server too. Proof: `web/tests/accounts.test.ts` “is signed
  in on each device until that device is signed out”.
- **7.4.2** With an account all its sessions go. Somebody who is suspended stays signed in, to read why, but can
  do no more than a visitor. Proof: `departure.test.ts` “takes two weeks, and then nothing is left”;
  `suspend.test.ts` “takes away what a member may do, and leaves what is theirs”.
- **7.4.3** After a change of how one signs in, the other sessions can be ended. **Differs.** A new password and
  a new second step end them without a question. After any other change the page does not offer it at that
  moment: the letter about the change says what to do, and the button is on "Моят профил". Proof:
  `accounts/own-account.test.ts` “signs out all devices but this one, and is told in a letter”;
  `own-second-step.test.ts` “signs out the other devices, and is told to the member”; `new-password.test.ts`
  “signs out everywhere, and nobody else”; `accounts/sessions.test.ts` “can end all but this one”.
- **7.4.4** Every page of a member and of our team has the button "Изход". Proof: `pages.test.tsx` “every page
  of a member and of our team has a way out”.
- **7.4.5** We can sign out one member, or everybody, [from the server](../procedures/sign-out.md). Proof:
  `core/tests/staff.test.ts` “a member is signed out everywhere, also where only the code was missing”,
  “everybody is signed out at once”; `command.test.ts` “signs out one member, or everybody”.

## 7.5 Against a stolen session

- **7.5.1** Whatever could cost somebody their account asks for a sign-in of the last 15 minutes. Proof:
  `accounts/own-account.test.ts` “is asked for by a new session only”, “needs a new session”;
  `own-passkeys.test.ts` “needs a new session”; `own-second-step.test.ts` “needs a new session”;
  `departure.test.ts` “needs somebody who has just signed in”.
- **7.5.2** Members see their sessions and can end each of them. **Differs.** They need no new sign-in for that.
  It gives nobody anything, and whoever sees a stranger's device should not have to wait. Proof:
  `accounts/sessions.test.ts` “has only those of the member”, “signs out that device and no other”, “does not
  work with a session of somebody else”.

## 7.6 Sessions after Google and Apple

- **7.6.1** How long a session lasts and when it ends is as we have [written it
  down](../accounts.md#google-and-apple). Proof: `ways-in.test.ts` “says how long one stays signed in, and on
  how many devices”; `db/tests/sessions.test.ts` “lasts for as long as it is used, up to its end”.
- **7.6.2** No session begins before somebody has pressed the button here, in this browser. Proof:
  `visit.test.ts` “ends in the browser in which it began”; `web/tests/providers.test.ts` “is worth nothing in
  another browser”.

## Answers from Google and Apple

Chapters [9](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x18-V9-Self-contained-Tokens.md) and
[10](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md) of the standard have points
for a site that asks others who somebody is. The other points of these chapters are for those who answer.

- **9.1.1** The signature is checked before anything is read. Proof: `core/tests/providers.test.ts` “is not
  believed if somebody else has signed the answer”.
- **9.1.2** Only one kind of signature counts, RS256. Proof: `core/tests/providers.test.ts` “is not believed if
  the answer is signed by %s”.
- **9.1.3** The keys come from the fixed addresses of the two, and never from the answer. Proof:
  `core/tests/providers.test.ts` “is not believed if the answer is signed by %s”.
- **9.2.1** An answer that is too old, or does not say how old it is, is refused. Proof:
  `core/tests/providers.test.ts` “is not believed if the answer %s”, “may bring an answer from a clock that
  differs a little”.
- **9.2.3** So is one that was made for another site. Proof: `core/tests/providers.test.ts` “is not believed if
  the answer %s”.
- **10.1.1** Nothing from them reaches the browser, and of what they say we keep only the number and the
  address. Proof: `core/tests/providers.test.ts` “has a number there and an address”.
- **10.1.2** An answer counts only for the visit that began in the same browser. Proof: `visit.test.ts` “ends in
  the browser in which it began”, “has another ticket each time, and does not say it to the provider”.
- **10.2.1** An answer that somebody else has fetched is worth nothing. Proof: `core/tests/providers.test.ts`
  “cannot bring the code of another visit”; `web/tests/providers.test.ts` “is worth nothing in another browser”.
- **10.2.2** A visit that began with one of the two can not end with the other. Proof: `visit.test.ts` “ends at
  the provider and in the language with which it began”.
- **10.5.1** The answer has to name the visit for which it was asked. Proof: `core/tests/providers.test.ts` “is
  not believed if the answer %s”.
- **10.5.2** The number at the provider says who it is, not the address. Proof: `visit.test.ts` “comes to the
  same account the next time, also with another address”.
- **10.5.4** An answer for several sites is refused. Proof: `core/tests/providers.test.ts` “is not believed if
  the answer %s”.
