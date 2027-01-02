# 0006. Every request comes in through one function

- **Date:** 2026-12-22
- **Decided by:** session for step 1.6
- **Status:** accepted

## Situation

The website and an app that is updated rarely talk to the same server. Checks that each address has to
remember are forgotten sooner or later, and a changed answer breaks phones that nobody can update.

## Decision

- **A contract describes each address** in `packages/contracts`: method, path and Zod schemas. The server,
  the client and `openapi.json` all come from it. `/api/v1/health` and `/api/v1/ready` are the first two.
- **`defineRoute` is the only way to make an address.** It takes a contract, an access rule, a rate limit
  and the work itself. Leaving one out does not compile, and rule R3 refuses a route made another way.
- **The order never changes:** count the request, check who asks, check what is asked, do the work, check
  what is answered. Fields that the contract does not name are dropped from the answer.
- **Errors carry a code, a sentence and the id of the request.** What broke is in the log, as the kind of
  error and the place in the code. Its text is left out, because it may quote what a person wrote.
- **Counters live in PostgreSQL,** in a table that is not written to the log of the database, so that all
  servers share them. Their names are hashed with a secret. If counting fails, the request fails.
- **A write may carry an `Idempotency-Key`.** A phone with a bad connection can then repeat it safely: the
  second time it gets the first answer.
- **The API only grows.** Rule R20 compares `openapi.json` with the one on `main` and refuses what an
  installed app would trip over. A change like that needs `/api/v2`.
- **People have their own type.** `aboutPerson` accepts only `Shown<T>`, and only the visibility function
  makes one (ADR 0015, rule R6). Pages can not import the database, so there is no way around it.

## Other options

- _tRPC._ Comfortable while the server and all clients change together. Installed apps do not.
- _Redis for the counters._ Faster, and one more service to run, pay for and secure. PostgreSQL is enough for
  what section 4 of the roadmap expects. Only `packages/db/src/requests.ts` knows the difference.
- _A framework such as Hono or NestJS inside Next._ It brings its own habits for what is one file here.

## Consequences

- Each counted request writes to the database once more. Addresses that cost nothing say `unlimited` and why.
- Forms use the API too (ADR 0011), so there are no server actions. Rule R3 refuses one that is not made with
  `defineAction`, which does not exist yet.
- An address may also have a limit for everybody together, which counts only requests that are right.
- A visitor is counted by the last address in `x-forwarded-for`, which our own proxy adds. Of a long (IPv6)
  address only the first half counts, because a home has all addresses that begin with it. Whoever sets up
  the hosting (1.10) has to check that exactly one proxy stands in front of the site. In front of the real site
  stand two, so there the first of them writes the address into a header of its own, and `CALLER_HEADER` names it
  ([ADR 0077](0077-the-real-site.md)).
