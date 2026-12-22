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
  `packages/core/src/accounts` and four tables.
- **Cryptography is not.** Argon2id, HMAC and random numbers come from Node. What Google, Apple and passkeys
  need will come from small libraries for exactly that (`jose`, `@simplewebauthn/server`).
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

## Other options

- _`better-auth` with adapters for all of the above._ The adapters would be about as long as our own code, and
  the parts that decide who gets in would be spread over both.
- _A service such as Auth0, or a server such as Keycloak._ The first gives the list of our members to another
  company. The second is one more server to run and to keep safe.
- _Only links by e-mail or codes by phone, no passwords._ Many of our members share a mailbox with their
  family, and a letter that arrives late keeps them out. Passkeys come with step 3.2.

## Consequences

- We carry the responsibility for this code. Step 3H goes through the OWASP ASVS point by point, and links
  each point to a test.
- Whoever tries one address more than 30 times in an hour also keeps its owner from signing in until the hour
  is over. The second part of this step puts a small task in the place of this limit.
- A test site is behind a password that browsers send in the same header as an app its token. The app will
  need another way through that wall (phase 7).
- The argon2id of Node is marked as new. The format of our hashes is the one that all libraries read, so a
  change of tool does not touch them.
