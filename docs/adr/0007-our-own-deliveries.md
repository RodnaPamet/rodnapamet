# 0007. Events are delivered from a table of our own, not by pg-boss

- **Date:** 2026-12-22
- **Decided by:** session for step 1.7
- **Status:** accepted, replaces the choice of pg-boss in section 4 of the roadmap

## Situation

A tree is saved, and afterwards the search, the graph and the mail have to hear about it. That has to survive
a crash at any moment, and whoever listens has to hear about one tree in the right order. The roadmap named
`pg-boss` for this. A closer look before building showed three things that do not fit:

- It orders by the time at which a transaction began. Two people who save the same tree at once can begin in
  one order and finish in the other, and the search would keep the older version.
- It deletes jobs that failed or got too old. The next event for the same tree would then go ahead as if
  nothing were missing.
- It creates and changes its own tables. Our roles may not do that, and our migrations only add (G9).

## Decision

- **`emit(tx, event)` writes the event in the same transaction as the change.** Either both exist or neither.
- **The database numbers the events.** A trigger holds a lock for the one thing the event is about and only
  then draws the number, so the numbers follow the order in which the changes became visible.
- **`delivery` has one row for each event and listener.** A worker takes a row for a limited time and renews
  it while it works. If the worker dies, the time runs out and another one takes over.
- **A later event about the same thing waits for the earlier one,** also when that one was given up. Other
  things go on.
- **After twelve tries, spread over about six hours, an event is given up.** It stays in the table until a
  person has looked: `pnpm worker failures` and `pnpm worker replay <consumer> <position>`.
- **An event that no listener of a worker knows waits** (added in step 5.4). While a new version goes live,
  the site can already say what only the newer worker understands. A listener that is added for an event which
  exists already does not have this protection, so it gets a new event.
- **At least once, not exactly once.** Every consumer has to leave the same after two times as after one.
  `apps/worker/tests/consumers.test.ts` tries that for each of them, and fails for one without an example.
- **An event carries ids, never words.** The database refuses anything else, so neither the table nor a list
  of failures can hold something that a person wrote.

## Other options

- _pg-boss with our own order on top._ We would keep the hard part and still have its tables and habits.
- _Kafka, RabbitMQ or a service in the cloud._ They do not share a transaction with our data, so an outbox is
  needed anyway, and they are one more thing to run.
- _`LISTEN` and `NOTIFY` instead of asking every second._ Saves up to a second of waiting. It can be added
  without changing anything else, and asking stays necessary for whatever was missed.

## Consequences

- About 350 lines of our own in `packages/db/src/deliveries.ts` and `apps/worker/src/worker.ts`, with tests
  that kill a worker in the middle, run two against each other and let the database go away.
- An event that was given up holds back everything later about the same thing. That is meant, and somebody has
  to notice: the alarm for it comes with 1.10.
- Work at a certain hour, such as retention, is not part of this. It is added with the first thing that needs
  it.
