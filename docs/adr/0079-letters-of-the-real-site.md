# 0079. Scaleway sends the letters of the real site, from a name of their own

- **Date:** 2 January 2027
- **Decided by:** Ivaylo (the company), session, step 6.1 (the rest)
- **Status:** accepted

## Situation

The site writes to its members: codes for signing in, answers, requests of relatives. Google sends no letters (ADR
0009), and an ordinary mailbox may send only a few hundred a day. Mailboxes such as Gmail and abv.bg put a letter
aside, or refuse it, when the name it comes from does not say who may send for it.

## Decision

**Scaleway sends them.** It is a French company with its computers in Paris, so names and addresses stay in the
EU. It takes letters by SMTP, which our worker speaks already, so no code knows the company and another one can
follow with four answers to a script. Thirty thousand letters a month cost about 7.50 euro.

**The letters come from `pisma.rodnapamet.bg`.** The mailboxes of `rodnapamet.bg` work today, and their records
stay as they are. If letters of the site should ever be taken for advertising, the mailboxes of the team do not
suffer. And because nothing else sends from this name, its rule for forgeries can be the strictest one from the
first day: refuse them.

**Answers go to the team.** What is sent to `pisma.rodnapamet.bg` itself is lost, for Scaleway receives no letters
for us. Every letter therefore names the mailbox of the team as the place for an answer, unless it names somebody
else. The program that hands over the letters sees to it, so no single letter can forget it.

**The script sends a letter on trial.** `letters.sh` used to sign in and leave again. That said nothing about
whether the company takes letters from this address, and nothing about what a mailbox thinks of them. Now one goes
to the team, and it says where to look for SPF, DKIM and DMARC.

## Rejected

- **An American company,** as most of the well-known ones are. Google is one already. For letters there is a European
  one that suffices.
- **Scaleway's own interface instead of SMTP.** It would tell us which letters came back, at the price of code for
  one company. Its page shows the same to a person. If many come back, this is worth doing.
- **Sending from `rodnapamet.bg` itself.** Its records belong to the mailboxes of the team, and a mistake in them
  would stop both.

## Consequences

- Our program no longer learns at once that an address does not exist: Scaleway takes the letter first and tries
  later. It then stops sending there by itself.
- Scaleway sees the address and the text of each letter. The page about personal data names it.
- Before the real site opens, somebody looks at a letter on trial at Gmail and at abv.bg (human proof).
- Texts to telephones need another company, which is still to be chosen.
