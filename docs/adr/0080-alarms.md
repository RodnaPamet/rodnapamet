# 0080. Alarms

- **Date:** 2 January 2027
- **Decided by:** session, step 6.2
- **Status:** accepted

## Situation

The roadmap wants the site to be there 99.9% of the time, pages within half a second, what somebody saves within a
second and uploads looked at within ten minutes. Somebody has to hear when that is not so, without looking at a
screen all day. Our team is small and nobody of it is paid to be awake. The programs already write a line for
everything they do ([ADR 0078](0078-what-the-site-writes-down.md)).

## Decision

**An alarm is about something that people notice, never about its reason.** There are thirteen: two are about what
Google sees when it opens the site from outside, three about requests that break or are slow, and eight about the
worker. A full memory or a busy processor does not ring. It is where one looks afterwards.

**Each has a heading in [alarms.md](../procedures/alarms.md)** that says what to do, and the letter links to it. A
test refuses an alarm without one.

**Google opens the site from several parts of the world.** The address that it asks, `/api/v1/ready`, answers only
if the database does. On the real site it also opens the home page. That is the only alarm that does not depend on
our own programs.

**The others count the lines of our log.** Nothing new is sent or stored, and the rule that a line has no names and
no words of members stays the only one that we need.

**The worker says itself what is late.** Every minute it asks the database which work has waited for too long, and
writes the kind of it: uploads and letters after ten minutes, texts of recordings and scans after a day, everything
else after an hour, and whatever was given up at once. It does the same for its own regular tasks and for the virus
scanner, when that does not answer or has had no news for three days. A count of lines that say "done" could not
see work that nobody begins. The line that says "I have looked" is counted too, so its absence is an alarm as well.

**An alarm needs to be true for some minutes.** One broken request in a quiet night is not one, and neither are
twenty slow ones. So the limits are at least five broken requests in ten minutes and more than 1% of all, and at
least fifty requests in half an hour for the slow ones.

**The alarms are the same on the test site,** with two differences: Google asks there every five minutes instead of
every minute, and the silence of a worker that was put to sleep stops being an alarm after an hour. `alarm.sh` lets
each of them ring there on purpose.

**They go to one mailbox by letter.** It is the account that made the site, unless somebody names another. The
address is at Google and not in this repository.

**`ask.sh` gives the worker its commands at Google,** because what was given up can only be looked at and started
again with them. It refuses the command that names a member: Google keeps for more than a year who asked for what,
in these words.

## Rejected

- _An alarm for each sign of trouble_ (memory, processor, connections). They ring when nobody notices anything, and
  after the third time nobody reads them.
- _Burn rates of an error budget,_ as Google's book about running sites has them. They are right for a site with
  many requests. With ours in the first year a single night would say nothing.
- _Text messages or a service that calls somebody._ Nobody has promised to be awake. When somebody has, Google can
  send both, and it is one more channel in `alarms.tf`.
- _A company that looks from outside and is not Google._ If all of Google is away, we learn it from the members.
  One more account and one more bill are not worth those hours.
- _A page that shows whether the site is well._ It would need to lie somewhere else to be of use. It can come when
  there are many members.

## Consequences

- Google asks nothing for the alarms until September 2027, and then 35 cents a month for each, so about five
  dollars. Opening the site from outside and counting lines stays within what is free.
- All of it has been tried with pretended programs, and against Google's own description of what an alarm may hold.
  Whether each letter really comes is for a person to see on the test site. Phase 6 is not done before that.
- Whoever renames a field of the log, a kind of waiting or a heading of the page sees a test fail.
