# 0011. Messages to us arrive by e-mail

- **Date:** 2026-12-22
- **Decided by:** session for step 2.7
- **Status:** accepted

## Situation

The first site sent people with ideas to a form at Google. Our own form is the first place where somebody whom
we do not know can make the site keep something and send letters. Robots look for such forms, and use them to
send advertisements to us or, through the letter that says thank you, to others.

## Decision

- **The inbox is the mailbox that the team reads anyway** (`TEAM_MAILBOX`). Each message arrives there as a
  letter, and the answer to it goes to whoever wrote. A second inbox inside the site would need accounts,
  roles and somebody who looks into it every day.
- **The site keeps a message for 30 days,** in case the letter is lost, and then deletes it. Visitors can add
  a message and never read one. The rules of the database see to both.
- **Whoever wrote gets a letter as soon as the team has the message,** and not before. It repeats nothing of
  the message, because the address may belong to somebody else. One address gets at most one such letter a day.
- **Forms use the API, not server actions.** The API has contracts, access rules and limits already
  (ADR 0006), the phone app will use the same addresses, and a form on another site can not reach it, because
  it takes only JSON.
- **There are two limits.** One home may send 5 messages in an hour, all visitors together 200 in a day.
- **One field is hidden from people.** Programs that fill in everything betray themselves. The form then says
  that the message was not sent and shows our address, in case it was a person after all.
- **The browser refuses a message with an ЕГН,** so that it is not sent at all. The server checks again.

## Other options

- _A test that tells people from robots (reCAPTCHA and others)._ It tells another company about each visitor,
  is hard for people who see badly, and robots pass it.
- _Accept everything and sort it later._ Then the letters to others would go out first.
- _Server actions._ They work without scripts. The price is a second way into the server, which has to repeat
  every check of the first.

## Consequences

- Without scripts the form can not be used. The page says so and shows our address.
- Somebody with many network addresses can use up the 200 messages of a day. Then the form says that it takes
  no more, and the address on the page still works. If that happens, we need a limit that tells them apart.
- Several homes behind one address of a phone company share its 5 messages. The form says when that happens.
- The mailbox belongs to the people who read it. How long letters stay there is not decided by this code.
