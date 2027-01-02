# When an alarm rings

For whoever looks after the server. Google writes a letter when something is wrong, with the name of the alarm and a
link to one of the headings below, and another letter when it is over. Why these and no others:
[ADR 0080](../adr/0080-alarms.md).

Each alarm says what people notice, and not yet why. So first:

1. Open the site yourself, and do what the alarm is about.
2. Was something changed in the last hour? [A version](https://github.com/RodnaPamet/rodnapamet/actions), a setting
   at Google, a key? Then take it back first and look for the reason afterwards. Going back to the version before is
   `deploy/google/show.sh <project> before`, or "Go back" in [docs/deploy.md](../deploy.md).
3. Is it Google? [Its own page](https://status.cloud.google.com) says what is broken in `europe-west1`. Then it helps
   to wait.
4. Otherwise look at the lines that our programs write, in
   [Logs Explorer](https://console.cloud.google.com/logs), bucket `programs`. The questions below go into its field.

If members lost something, or somebody could see what was not meant for them, write down when you noticed it. The law
gives us 72 hours from then.

## The site does not answer

Google opened it from several parts of the world, and at least two of them got no answer, or the answer that the
database is away.

- Does the page say that it is closed for a while? Then somebody has closed it on purpose, and it rings until they
  [open it again](../deploy.md#the-real-site).
- Ask for `https://<the site>/api/v1/health`. If this answers and `/api/v1/ready` does not, the site is awake and has
  no database. Open [Cloud SQL](https://console.cloud.google.com/sql): is it running, is its disk full, is it just
  being looked after? The real one has a twin that takes over within about a minute.
- If neither answers, ask for `log_id("run.googleapis.com/stderr")`. A program that stops at its start says there
  which setting it misses.
- On the real site also open [the front door](https://console.cloud.google.com/net-services/loadbalancing): it can
  be closed while the site behind it is well. Its address must be the one in the records of the domain.

## The certificate ends soon

Without one every browser warns people away. Google renews it by itself a month before it ends, and here that did not
work. Nearly always the record that proves that the domain is ours has gone from the list of the domain:
`deploy/google/up.sh <project>` prints which records belong there. Google tries again by itself some hours after they
are back.

## Requests break

At least five requests in ten minutes ended with "something went wrong", and more than one of a hundred.

- A site that is closed on purpose turns requests away, and they count.
- `jsonPayload.status>=500` shows which pages and requests. `jsonPayload.broken:*` shows where in the program.
- Everything breaks: look at the database as above, and for a key that was changed without `show.sh`.
- One thing breaks: it came with a version, so go back to the one before.

## Pages are slow

One of twenty pages and answers took longer than half a second, over half an hour.

- `jsonPayload.page:* AND jsonPayload.milliseconds>500` shows which. `databaseMilliseconds` in the same line says how
  much of it was waiting for the tables, and `databaseTimes` how often it asked.
- All pages, and the tables take long: somebody reads the whole archive, or the database is too small. Cloud SQL shows
  how busy it is.
- All pages, and the tables are quick: too few instances. [Cloud Run](https://console.cloud.google.com/run) shows
  how many there are. More than now is a change of `size` in `deploy/google/main.tf`.
- One page: that is work for the next version, and no reason to get up at night.

## Saving is slow

The same for everything that changes something, with one second as the limit.
`jsonPayload.milliseconds>1000 AND NOT jsonPayload.route=~"^GET"` shows which. If many wait for the tables at once, one
change holds what the others need, and a new start of the site ends it: `deploy/google/show.sh <project> <version>`
with the version that is shown now.

## The worker is silent

For ten minutes it has not said that it looks after its work. So nobody gets a letter or a code, and nothing that
members send is looked at. Nothing is lost: all of it waits.

- Does it sleep? `deploy/google/worker.sh <project> on` wakes it.
- Otherwise `resource.type="cloud_run_worker_pool"` shows its last words. If it starts again and again, it says
  each time which setting it misses, or that its memory was not enough.

## Uploads wait

A photograph or a recording has waited for over ten minutes to be looked at. Members see "Проверяваме файловете".

- If "The scanner is away or out of date" rings as well, begin there.
- If very many came at once, it only needs time: `jsonPayload.consumer:* AND jsonPayload.outcome="done"` shows that
  one after the other is done. Two workers do twice as much:
  `gcloud run worker-pools update worker --instances=2 --region=europe-west1 --project=<project>`, and back to one
  afterwards.

## Letters wait

A letter or a text message has waited for over ten minutes. Some of them hold a code with which somebody wants to come
in.

- `jsonPayload.outcome="postponed"` shows what the company that sends them answered.
- Open the page of that company: [is it working](https://status.scaleway.com), is the bill paid, is the domain still
  confirmed?
- After a changed key: `deploy/google/letters.sh <project>` gives the new one to the site.
- They go out by themselves once it works, at the latest an hour later.

## Recordings and scans wait for their text

For a day nobody has written down what is said in a recording or stands in a picture. They can be seen and heard
without it, so this has time until the morning. If "Uploads wait" does not ring, the worker has too much to do for
one. `jsonPayload.outcome="postponed"` shows whether one of them fails each time.

## Other work waits

Something else has waited for an hour: a notification, the search of the archive, the cleaning up after somebody who
has left. `jsonPayload.outcome="postponed"` shows what and why. If it
shows nothing, the site may be newer than the worker and speak of things that this one does not know: bring the
newest version to both.

## Something was given up

The worker has tried something twelve times, over several hours, and stopped. What comes later for the same item or
member waits behind it, so this does not go away by itself.

1. `deploy/google/ask.sh <project> failures` lists them, the oldest first: who should have done it, its number, what
   had happened, and what went wrong.
2. Find the reason and remove it. Mostly another alarm rang before.
3. `deploy/google/ask.sh <project> replay <consumer> <position>` starts it again, for each of them.

The alarm ends when the list is empty.

## A regular task has stopped

The worker is awake, but one of the things that it does every minute or every hour has not worked for a while:
deleting the accounts whose thirty days are over, cleaning up, the daily letters. Ask for
`jsonPayload.task:* AND jsonPayload.broken:*`, which shows the task and where in the program it broke.

## The scanner is away or out of date

The program that looks for harmful files does not answer, or has had no news about them for three days. While it is
away, files wait. While it is out of date it goes on, and can miss the newest ones.

- `deploy/google/ask.sh <project> scanner` says whether it finds the file for trying scanners.
- `resource.type="cloud_run_worker_pool" AND textPayload:"database"` shows what it heard when it asked for news.
  Waking the worker again makes it ask at once: `deploy/google/worker.sh <project> off`, and then `on`.

## The safety copy is late

Every hour a program brings what is new to Scaleway ([ADR 0081](../adr/0081-a-copy-with-a-second-company.md)), and for
six hours it has not once come to its end. Nothing is lost by that alone. But if Google fell away today, we would have
the state of an older day.

- `resource.labels.job_name="copier"` shows each of its tries. Three lines say how each part went: `backup.gone` is the
  list of who is gone, then come `backup.database` and `backup.files`. Just before a line with `broken` stands, in the
  words of the program, what was in its way. One part that fails does not keep the others from going.
- "AccessDenied" or "403": a key has ended, or somebody has changed what it may do. For our own files
  `deploy/google/key.sh <project> backup new` makes a new one, and for the place at Scaleway
  `deploy/scaleway/up.sh <project> new`.
- "max-delete": since yesterday more than 20,000 files are gone from ours. If nobody meant that, **do not let it copy
  that**: stop it with `gcloud scheduler jobs pause copier --project=<project> --location=europe-west1`, and bring the
  files back first. Google keeps what was deleted for 30 days.
- Only `postponed`: one of them is still busy, with very many new files or because something hangs. It ends after a day
  at the latest. [Cloud Run](https://console.cloud.google.com/run/jobs) shows since when, and can stop it. The next
  one goes on where it was.
- It was stopped for too little memory: the archive has grown. `copier.tf` in `deploy/google` says how much it gets.

## Letting them ring on purpose

So that somebody has seen each letter before it is needed. On the test site, because the alarms of the real site are
the same:

1. `deploy/google/worker.sh <project> on`, and wait until it says that it is awake.
2. `deploy/google/alarm.sh <project> all`. It writes lines as if everything had gone wrong, marked with `trial`,
   closes the site to everybody outside, and asks for a certificate that lasts for years. Where there is a second
   company it also takes every safety copy for late. Then it waits for you.
3. Within a quarter of an hour there is a letter for each, except for "The worker is silent". Open the link in
   one of them.
4. Press Enter. Within an hour there is a letter for each that says it is over.
5. `deploy/google/worker.sh <project> off`. Ten minutes later "The worker is silent" comes too.
6. Note who did it, when, and which did not come. The site does not open before somebody has done this.

## Who gets the letters

The Google account that ran `up.sh` first. Another mailbox: `ALARMS=somebody@example.org deploy/google/up.sh
<project>`. Google remembers it, and it stands nowhere in this repository. One person is not enough for the real
site: take a mailbox that several people read.
