# 0020. The account of somebody who has died goes after two weeks of silence

- **Date:** 2026-12-22
- **Decided by:** session, step 3.6
- **Status:** accepted; what heirs get waits for our lawyer

## Situation

Members die, and sooner or later their family asks. The law lets heirs and others with a legal interest see
the data of somebody who has died, and have a copy (ЗЗЛД, чл. 25е). It says nothing of messages, or of what
the data tells about people who are alive. The account itself has to go too: as long as there is one, the
family tree counts its owner as living ([visibility.md](../visibility.md)).

The proof is a piece of paper that somebody shows us. If it is false, or about somebody else of the same name,
we would give a living person's data to a stranger and delete their account.

## Decision

- **Our team reports a death with the request that told of it.** The request has to be confirmed, still open,
  and about somebody who has died.
- **The member then has fourteen days to object.** They get a letter and a text message, and keep the account
  with the button that takes back any other deletion. Until those days are over nobody gets anything. If
  somebody is just trying to get back into the account in writing, that counts as an objection too.
- **Then the family gets its copy, and after our answer the account goes**, as it does for whoever leaves
  ([ADR 0017](0017-leaving.md)). It does not go before the answer, so that there is time for the copy. If we
  refuse the request because the proof was wrong, the account stays.
- **What heirs get is decided for each table**, in `DATA_HANDLING` beside what the member gets. A new table
  does not compile without an answer. They get the address, the telephone, the profile, the consents and
  whether there was news, a role or an allowance. They do not get messages, ways to sign in, devices, the log
  of actions, or earlier addresses and numbers, which can belong to somebody else by now.
- **Both acts of our team stay in the log**: who, when, for which request and for which account.

## Other options

- _Delete at once, because the proof was seen._ A mistake could not be put right.
- _Ask the member by telephone._ Good, and the procedure says so, but a program cannot check it.
- _Keep the account as a memorial._ Nobody would be there to look after its settings and its consents. What the
  family wants to keep belongs in the tree and in the archive.
- _Give the heirs everything, like the member._ It has what others wrote and where they live. The law gives a
  right to the data of the one who has died.
- _Give the heirs the account._ They would read the messages, and we could no longer tell who agreed to what.

## Consequences

- An answer to heirs takes at least two weeks of the month that the law gives. The team has to begin at once.
- If a second heir asks after the account is gone, there is nothing left to give. The procedure therefore asks
  the team to look for other open requests about the same person before it closes the first.
- When members keep trees, photographs and messages, each of those tables needs its own answer for heirs, and
  a tree needs somebody who takes it over.
