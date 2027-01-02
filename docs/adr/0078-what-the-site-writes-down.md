# 0078. What the site writes down about how long it takes

- **Date:** 2 January 2027
- **Decided by:** session, step 6.2
- **Status:** accepted

## Situation

The roadmap asks for traces, metrics and logs without personal values, and for a place in the EU that collects
mistakes. The API already wrote one line for each request ([ADR 0008](0008-settings-files-mail-and-log.md)).
Nothing wrote how long a page took, or whether it waited for the database or for the files. At Google the log of
our programs lies in Belgium for 30 days ([ADR 0076](0076-worker-and-files-at-google.md)).

## Decision

**One line for each page that is shown,** as for each request to the API: which page, how long it took, how it
ended, how often it asked the database and the storage, and how long it waited for them. The page is named as the
folder of the site calls it, such as `/[locale]/arhiv/[id]`. What somebody looked for, and which item they opened,
is not in it.

**OpenTelemetry measures, and our own log keeps what comes of it.** Next.js tells OpenTelemetry about each piece of
its work, and our database and storage do the same. `apps/web/src/server/measure.ts` listens, adds up what belongs
to one request and writes the line. The pieces themselves are then forgotten. No collector runs beside the site,
and nothing is sent anywhere.

**All lines of one request carry the same number,** `trace`, also those that a library prints. The number is made
for the request and says nothing about who asks.

**A mistake is written so that Google's Error Reporting takes it up.** It groups mistakes by their kind and place,
and shows when each was first seen. So there is no second company that learns about our mistakes. The text of a
mistake is still never written.

**Google notes a few requests by itself,** one in ten seconds at the most, with the address that was opened. Cloud
Run has no switch for that. The description tells it to keep those notes in the EU.

## Rejected

- _Sending the pieces to Google's Cloud Trace._ It would show a request as a picture. But Next.js writes the full
  address into them, with the words that somebody searched for. Each new piece would have to be looked through, and
  the sums in our lines answer the same question.
- _A program that collects (OpenTelemetry Collector), or Prometheus._ One more program that has to be awake, for
  numbers that Google can count from the log.
- _Sentry or GlitchTip in the EU._ They show a mistake better. They are one more company, or one more program of
  ours, that receives what broke and for whom.
- _The number that Google gives a request instead of our own._ Then every line of ours could be laid beside
  Google's list of who opened what.

## Consequences

- Alarms count our lines: how many requests were slow, and how many broke. They come with the second part of this
  step.
- A page that comes ready-made from Google's stores, or that `proxy.ts` only sends on, has no line. Google's own
  list of requests has those.
- Google's pages disagree on where Error Reporting keeps its groups when the log lies in one region. The test site
  has to show it, before anybody relies on the letters it sends.
