# 0012. Accounts are our own code, cryptography is not

- **Date:** 2026-12-22
- **Decided by:** session for step 3.1
- **Status:** accepted. Replaces `better-auth`, which the roadmap had named

## Situation

The roadmap planned to use the library `better-auth` for sign-up and sign-in. Step 3.1 read it (version
1.7.30) beside our own rules, which had grown since:

- The database belongs to roles with row policies (ADR 0003). The library expects one role that may read and
  write every account.
- Tokens are kept only as hashes. The library keeps those of its sessions as they are.
- Letters are written by the worker from the id of an event (ADR 0007), so no secret passes through a queue.
  The library hands the finished link to a function inside the request.
- Every address has a contract, an access rule and a limit (ADR 0006). The library brings its own addresses,
  its own limits and its own errors.
- Some members will have only a telephone. The library needs an e-mail address for everybody and makes one up.

We would have switched off or replaced most of it, and then followed the repairs of all of it: in November
2026 one of its versions closed twelve security reports, several in parts that we would use.

## Decision

- **Rules, use cases and tables are ours**, in the usual places: `packages/domain/src/accounts`,
  `packages/core/src/accounts` and sixteen tables.
- **Cryptography is not.** Argon2id, HMAC, signatures and random numbers come from Node. What Google and
  Apple need comes from a small library for exactly that (`jose`).
- **An address is proved before there is an account.** Until then only a wish is kept, for a day. The link in
  the letter opens the account only together with the password, because somebody else may have typed the
  address.
- **Answers do not tell whether an address has an account.** Signing up and asking for a new password always
  answer the same, and the letter says the rest. Signing in does the same work for an unknown address. A test
  measures the time.
- **A link carries its own signature** and stands behind the `#` of the address, which browsers do not send to
  servers. Neither the database nor a log has anything that would open an account. The signature is for the
  whole wish, with its address and time. The id alone would not do: the sender chooses it, and could use it
  again for the address of somebody else.
- **One session per device.** The database keeps the hash of its token. A browser has the token in a cookie
  that scripts can not read and other sites can not use to change anything, an app sends it in a header. A
  session ends after 30 days without a visit (app: 90), and in any case after 180 (app: 365).
- **A new password ends every session** and is told to the member in a letter.
- **Easy passwords are refused** with the 5,000 most used ones that our other rules let through. No password
  or part of its hash goes to a service of somebody else.
- **Tries are counted for the caller and for the address that is tried**, under names that tell nothing.
- **Nobody can use up for nothing what others need too.** After ten tries for one address in an hour, each
  further one costs a small task: the device looks for a number that gives a hash with many zeros. Our pages
  and our app do it by themselves, while the button says that it is working. There are no pictures to
  click, and no service of another company learns who visits us.
  - A task is a sealed text with its own end, so the database keeps nothing for those who never answer. It
    is good for one request, for ten minutes, and only for what was asked.
  - It takes a computer about a quarter of a second at first, and up to two seconds if it goes on. An old
    telephone may need ten times as long.
  - Only paid tries count towards the end of all tries, which is 100 in an hour for one address.
  - The same holds for letters (two of five in an hour are free for each address), for messages to our team
    (50 of 200 in a day), and for codes by phone, where already the first one costs a task.
- **A browser whose user has proved an address or a number has tries of its own** for a year. A cookie notes
  it: a name for the browser and up to five seals, from which nobody can read the addresses. It opens
  nothing. A letter with a new password gives the same, so it opens the way in for a member whose tries were
  used up by somebody else.
- **Whoever has no e-mail signs in with a code by text message**, without a password. The first code also
  opens the account, so the page is the same for new and old members and tells nobody which they are.
  - The code is calculated from our secret, the id, the number and the time, as the signature of a link is. The
    database holds only that somebody waits for one.
  - It works for 10 minutes and once, and five tries end it, wrong or right. The database counts them, so that
    many tries at the same moment do not get through together.
  - Strangers get five codes a day at most for one telephone, however its number is written. That leaves
    them 25 guesses a day out of a million. The whole site sends 60 an hour, because each costs money and strangers
    could make us pay for thousands.
  - Only Bulgarian mobile numbers get one. The number is checked before it leaves the browser.
- **A number opens an account without a question only for 90 days after its last code** (step 3.2). Operators
  give a number that somebody has left to somebody else, and its next owner must not inherit the account.
  - Afterwards the right code is not enough. The page asks whether the old account is theirs, and only
    whoever has just proved the number sees the question.
  - "No" opens a new account. The number leaves the old one, whose owner hears of it by e-mail.
  - "Yes" is not believed if the account has an address as well: then only a sign-in with that address opens
    it. If it has no address, the page asks for the name in the profile (step 3.3). Capitals, the order of
    the words and Latin letters do not matter, but every word has to be there. The page never says the name.
  - Five wrong names close this way for good, however many codes they came with. Then only our team can help,
    or a passkey of the account. Whoever guesses has the telephone in hand, so no stranger can close it.
  - An account without a profile opens at once. Without a profile a member can do no more than a visitor, so
    there is nothing in it to protect.
  - Nobody can take the number from an account that has nothing else, because its owner would be locked out for
    good. Whoever answers "no" there signs up by e-mail, and gets the number once its old account has moved.
  - Every code proves the number again, so whoever signs in this way every few months never sees the question.
- **Members change what they sign in with only shortly after a sign-in**, on the page "Начини за вход" (step
  3.2). Whoever finds an open computer cannot take the account with it.
  - A sign-in counts for 15 minutes. After that the page asks for a new one, and any way in is good for it.
  - A new address or number has to be proved with a code first. The last way in cannot be removed.
  - The old address or number hears of every change at once.
  - For 7 days the old address gives everything back: a new password from there puts the old address and the
    old telephone back, takes away what came later, and ends every session. Of several changes the first one
    counts, because whoever had the address before a thief is not the thief.
  - Until those days are over nobody else can use the old address or number for an account. The page says so,
    and only to whoever has just proved that it is theirs.
- **Members can ask for a second step: a code from an authenticator app** (step 3.2). Then a stolen password, a
  read letter and a moved telephone number each open nothing alone.
  - It works with every app that knows RFC 6238, so nobody needs one of a certain company. The code is ours,
    after the one in inflect-compliance, because it is thirty lines around an HMAC from Node. The tests hold
    the examples of the RFC against it. The QR code is drawn by `uqr`, on our server, so no page of ours loads
    a picture from elsewhere.
  - Each way in stops at the same place and gives an id. This id, together with a code, begins the session. It
    lives for ten minutes and takes five tries.
  - Ten recovery codes come with it. Each works once and is shown once: the database holds them only as
    argon2id, as it holds passwords. A letter says when one was used.
  - Every code from the app counts once, also if somebody reads it over a shoulder.
  - Ten wrong codes in a day are the end for that day, because a code is only one of a million. Recovery
    codes still work then, so nobody can shut a member out in this way. The member hears that somebody has
    their first step.
  - A telephone cannot scan its own screen, so beside the QR code there is a link that opens the app, and the
    key itself for typing.
  - Turning it on or off and making new recovery codes needs a fresh sign-in, and the member hears of each.
    Turning it on signs the other devices out.
  - A new password by letter does not turn it off, or the mailbox would be enough again. Only an app that is
    less than 7 days old goes with it: a thief could have added that one to shut the member out.
  - The secret of each app is encrypted with a key that is not in the database (`SECOND_STEP_KEYS`), and
    bound to its member. A copy of the database lets nobody make codes.
- **A passkey opens an account alone** (step 3.2). It is a pair of keys on a telephone or a computer, which
  opens with a finger, a face or the code of the screen. That is something one has together with something
  one is or knows, so nobody is asked for a code from an app as well. No other site can ask for it, so nobody
  can be tricked out of it, as out of a password or a code.
  - We keep the half that only checks signatures. A copy of the database opens nothing with it.
  - What browsers and devices send is read by our own code, 130 lines around `verify` from Node. The usual
    library, `@simplewebauthn/server`, brings 24 packages with it, nearly all for proofs of who has built a
    device. We do not ask for that: it would tell us more about our members than we need. The tests hold five
    examples of the standard against our code.
  - Our question carries its own time and seal, as our links do, so the database keeps nothing for those who
    only ask. It is good for five minutes and once: a passkey answers only questions that are younger than its
    last one.
  - Passkeys belong to the name of the site without "www", for good. With another name, all of them would stop
    working.
  - The page for them says in one sentence what a passkey is, because most members meet the word here for the
    first time. The button for signing in with one stands below the form and shows only where the browser
    knows passkeys. No browser offers one by itself: the form is for everybody, a passkey for those who want it.
  - Adding and removing one needs a fresh sign-in, and the member hears of each. A new password by letter
    takes those away that are less than 7 days old, as it does with an app: a thief could have added them.
- **Our team can give an account back, but nobody of the team can do it alone** (step 3.2). It is for members
  who have lost every way in. [The procedure](../procedures/account-recovery.md) says how.
  - One opens it, another one approves it, and nobody does either for their own account. The database holds
    these rules as well, so a mistake in our code does not give an account away.
  - The account hears of it on every address and telephone that it has, and of those that it had until 7 days
    ago. A link in each letter leads to one button that stops everything. The page does not press it by itself,
    because programs that look for viruses open the links in letters.
  - After the approval 7 days have to pass. A "no" ends them, and only a new approval begins them again.
  - A "no" counts once. Otherwise a thief who has the old mailbox could keep the owner out for good.
  - The account gets one new address or number, and everything else that opened it is gone, also the 7 days
    in which old addresses can take it back. We hand out no password: the member asks for a letter or a code.
- **Google and Apple only tell us who somebody is.** We ask them for an address and nothing else, and keep
  no key to anything there. What they say counts after `jose` has checked its signature against their keys,
  for whom it is, its age and that it belongs to this visit.
  - A visit counts only in the browser in which it began. That browser keeps a ticket for an hour in a cookie
    that no other site can use, and the way there and back carries a seal made from it. So nobody can sign
    somebody else in to an account of their own.
  - Both bring people back with a form, so that the code stands in no address and no log of a server. Our API
    passes it on to a page of ours behind the `#`, as in our letters, and this page finishes the visit.
  - Someone's number at the provider decides whose account it is, not the address: addresses change hands.
  - The first time, the address joins them to the account that has it, or opens one. That is safe because no
    account of ours has an address that was not proved. Google and Apple can only vouch for mailboxes that
    they run themselves (`gmail.com`, companies with their mail at Google, `icloud.com` and the like). For any
    other address, a code goes there first.

## Other options

- _`better-auth` with adapters for all of the above._ The adapters would be about as long as our own code, and
  the parts that decide who gets in would be spread over both.
- _A service such as Auth0, or a server such as Keycloak._ The first gives the list of our members to another
  company. The second is one more server to run and to keep safe.
- _reCAPTCHA, which the old site has on every page, or a similar service._ It tells another company who
  visits us, and pictures to click keep out some of the people for whom we build this.
- _Only links by e-mail or codes by phone, no passwords._ Many of our members share a mailbox with their
  family, and a letter that arrives late keeps them out.
- _Only passkeys._ Many of our members have a telephone or a browser that is too old for them, or somebody
  else's computer in front of them.

## Consequences

- We carry the responsibility for this code. [Step 3H](../hardening/3H-sign-in.md) goes through the OWASP
  ASVS point by point, and links each point to a test.
- The task makes noise expensive, and does not keep out somebody who means it: a graphics card does it many
  thousand times faster than a telephone. Against guessing we have the limits and the refused easy passwords.
  So whoever does 90 tasks in an hour still closes an address for that hour, but not for its owner in a
  browser that is known, or after a letter.
- The app has no such mark yet. It comes with the app (phase 7).
- A test site is behind a password that browsers send in the same header as an app its token. The app will
  need another way through that wall (phase 7).
- A text message is the weakest of our ways in: numbers are moved to another card by deceit. Nothing here
  helps against that while the number still counts.
- Whoever loses the app and all recovery codes writes to our team, and waits for at least a week.
- Two of the team who deceive together are stopped by nothing but the letters to the member. The page "Изгубени
  профили" shows all of the team what was done, by whom and how they knew, so a third person can notice.
- Letters are the only warning. Whoever is signed in and reads no letters sees nothing of a recovery. A note on
  their pages would help, and nobody has built it.
- Somebody of our team who gets their account back has no rights any more, because a role counts only with an app
  that is older than the role. An administrator has to give it again.
- Without `SECOND_STEP_KEYS` only recovery codes open the accounts with an app. The key belongs in the backup
  of the settings, away from that of the database.
- Whoever loses the device with the passkey signs in as before. That is why nobody can have a passkey alone:
  each account keeps an address or a number.
- Whoever can open the telephone of a member gets in with the passkey on it, also a grandchild who knows the
  code of the screen.
- A device does not hear that its passkey was removed here, so it goes on offering it. The page has to say so.
- The app for telephones needs two files on our site that name it, and Android says its own name instead of
  the address of the site. Both come with the app (phase 7).
- The 90 days are our assumption. We found no rule or promise that says how long an operator in Bulgaria waits
  before it gives a number away. If one waits less, the next owner gets in without a question.
- The next owner of a number can lie and say that the old account is theirs, if it has nothing but the number.
  Then five guesses at the name are left, or fewer if somebody guessed before. In a profile with only a common
  first name, one of them may be right.
- A stranger can use up the five codes of somebody else's telephone for a few seconds of work. A member then
  waits until the next day, unless this browser is known. Nobody's telephone rings more than five times for
  strangers.
- Somebody who once signed up with an e-mail and once with a telephone has two accounts. The page "Начини за
  вход" adds the other one only as long as it has no account of its own. Two accounts can not be joined yet.
- Whoever still has the old mailbox can take the account back for 7 days, also after a change that the member
  wanted. We accept that: such a change is rare, and a stolen account is worse.
- Members with only a telephone cannot take anything back by themselves, because a number can be stolen as
  easily as it was changed. They write to our team.
- The page does not ask for the old password before it takes a new one, because some members have none. The
  fresh sign-in takes its place. [Step 3H](../hardening/3H-sign-in.md) notes this at point 6.2.3 of the ASVS.
- A new address or number leaves other devices signed in. Only a new password signs them out.
- Nobody can go to Google or Apple yet. That needs an account of ours at each, and the buttons in "Вход" and
  "Бъди" with the logos and the look that both prescribe. They come together, with a sentence on the page
  "Лични данни". Until then our API answers that this way in is not open.
- Both providers learn that somebody uses РоднаПамет, and when they sign in. That is why these are additional
  ways and never the only one.
- Apple can make up an address for whoever does not want to give theirs. Letters arrive there only from a
  sender that we have named to Apple.
- Text messages need a company that sends them, which then sees the numbers. None is chosen. Until then a
  test site sends them as letters to one mailbox (`STAGING_SMS_MAILBOX`), and without that setting they wait.
- The argon2id of Node is marked as new. The format of our hashes is the one that all libraries read, so a
  change of tool does not touch them.
