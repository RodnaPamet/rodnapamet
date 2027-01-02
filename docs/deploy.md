# Putting the site on a server

A server gets three images. `deploy/Dockerfile` builds them from this repository.

| Image     | What it does                                            | Started as                                                                                 |
| --------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `site`    | Answers visitors on port 3000                           | itself                                                                                     |
| `worker`  | Delivers events: letters, pictures, whatever takes long | itself                                                                                     |
| `worker`  | Sets up the database, or brings its tables up to date   | `node packages/db/scripts/set-up.ts`, once before the new version of the others is started |
| `scanner` | Looks for harmful files, for the worker alone           | itself                                                                                     |

[settings.md](settings.md) lists what each of them has to be told. The images contain no secret. The worker and the scanner have the same ones everywhere. The site has one of its own for each address: the pages are built with the places that files go to and come from.

**Try them before you send them anywhere.** `pnpm images:try` builds them, starts them with an empty
database, asks for a few pages and stops them again. It needs Docker and takes a few minutes the first
time. Every pull request does the same.

**The version** says when the last change was made (UTC) and which one it is, for example
`2026-12-22.0120.8fc1f4c`. The images are named after it, `/api/v1/health` answers it, and a test site shows
it at the bottom of every page.

## What a server has to do

- Run set-up first. If it fails, keep the old version running: tables are only ever added to (rule R17), so
  the old version works with the new tables.
- Send visitors to a new `site` only once `/api/v1/ready` answers 200. `/api/v1/health` only says that the
  program is alive.
- Give the programs `SIGTERM` and 30 seconds to finish what they have begun. Google gives them 10. That is enough for an answer of the site, and what the worker does not finish it begins again.
- Give the scanner 3 GB of memory and a way to fetch its signatures from `database.clamav.net`. It is there for the worker alone: everybody who reaches it could stop it.
- Give them nothing more than they need. They run as the user `node` (1000), without special rights, on a
  file system that they cannot change. Only `/srv/apps/web/.next/cache` has to be writable: there the site
  keeps pictures in the sizes that visitors asked for, and it may be empty at every start. At Google all of
  it can be written to, but only in memory, and it is gone when the program stops.

## Which images they are built on

The images of Node and PostgreSQL are named with their digest, so that they cannot change unnoticed (rule
R19). Dependabot proposes newer ones every week.

A test site, which is one that has `STAGING_PASSWORD`, also shows the samples for new sections at `/obraztsi`.
The real site answers that they do not exist. On your own computer `pnpm dev` shows them.

## The test site

It runs at Google Cloud in Belgium ([ADR 0009](adr/0009-hosting.md)) and shows the last merge. `deploy/google`
describes it. Only made-up people may ever be in it.

**Make it.** This needs an owner with a Google account that can pay, and costs about 12 dollars a month.

1. Open [Cloud Shell](https://shell.cloud.google.com), a terminal in the browser where Google already knows
   you, and paste:

   ```
   git clone https://github.com/RodnaPamet/rodnapamet && rodnapamet/deploy/google/up.sh rodnapamet-test
   ```

   The last word is the name of the project. If somebody in the world already has it, choose another one.

2. Answer its questions with `yes`. Before it makes anything it shows a list. It takes about 15 minutes, most
   of them for the database.
3. At the end it shows a name and a value. Save them on the page of GitHub that it names, and press "Run
   workflow" on the other one. A quarter of an hour later the site is there.

**Look at it.** The browser asks for a name, which may be anything, and for a password, which
`gcloud secrets versions access latest --secret=STAGING_PASSWORD --project=rodnapamet-test` shows to an owner
of the project.

**Every merge** goes there by itself (`.github/workflows/staging.yml`). GitHub has no key for that: Google
recognises this one workflow on `main`, and lets it bring new images and start them, nothing else. By hand it
is `deploy/google/deploy.sh rodnapamet-test`.

**Change it.** After a change in `deploy/google` an owner runs `up.sh` again, with the newest `main`. GitHub
can not do that, on purpose. What OpenTofu knows about the site is in a private bucket of the same project. No
password is in it.

**Remove it** with everything in it: `gcloud projects delete rodnapamet-test`. For 30 days Google can bring it
back.

**Give it a worker.** Without one nobody gets a letter, and what members send is not looked at. The worker
needs a mailbox to send from, and any will do that lets programs send. Once the site is there, an owner runs in
Cloud Shell, and answers its questions:

```
rodnapamet/deploy/google/letters.sh rodnapamet-test
```

The worker sleeps at first. `deploy/google/worker.sh rodnapamet-test on` wakes it, and `off` sends it to sleep
again. Awake it costs about eleven cents an hour, which is 80 dollars a month, so wake it for a trial only. What
came in meanwhile waits for it ([ADR 0076](adr/0076-worker-and-files-at-google.md)).

**Change a key to the files** that somebody may have seen: `deploy/google/key.sh rodnapamet-test uploads new`,
and the same with `files` and `downloads`. Then start everything anew with the version that it shows, which stands
at the bottom of every page: `deploy/google/show.sh rodnapamet-test <version>`. At last delete the old key under
"Cloud Storage", "Settings", "Interoperability".

There are no made-up people in it yet. Whoever tries something takes a made-up name, and an address that
they can read.

## The real site

The same description makes it, in a project of its own and with more of everything. Beyond the test site it has an
address with a certificate, a second database that takes over when the first fails, two sites and a worker that
are always awake, and Google's stores in many cities for whatever never changes
([ADR 0077](adr/0077-the-real-site.md)).

**It costs about 390 dollars a month from its first day,** before anybody visits
([capacity.md](capacity.md#what-the-real-site-costs)). So make it when its first rehearsal is near.

**Make it.** An owner runs the same script in Cloud Shell, and writes the address behind the name of the project:

```
rodnapamet/deploy/google/up.sh rodnapamet-real www.rodnapamet.bg
```

At the end it shows what is left to do:

1. Two lines for whoever looks after the name `rodnapamet.bg`. Google makes the certificate once it finds them
   there. They change nothing for visitors, who still come to the old site.
2. Four more lines, for the day on which visitors shall come to the new one. Until then they stay where they are.
3. A variable for GitHub, as for the test site.
4. Who has to agree before the real site changes. Open
   [Environments](https://github.com/RodnaPamet/rodnapamet/settings/environments), create `production`, tick
   "Required reviewers" and add yourself. Without this everybody who may start a workflow here can change the real
   site.

Then come the letters, as for the test site, with the company that sends them for the real one. The worker wakes by
itself here.

**Bring a version.** On the page
[Real site](https://github.com/RodnaPamet/rodnapamet/actions/workflows/production.yml) press "Run workflow" and
leave the field empty. It takes the version that the test site shows at that moment, so look at it there first.
This is what happens then:

1. The images are built for the real address, and the tables are brought up to date.
2. The worker gets the new version.
3. A tenth of the visitors see the new site. If it answers them, all do.
4. `deploy/smoke.sh` asks it for its version, a page in each language, a script, a picture and the database.

If anything goes wrong, all visitors see what they saw before, and the workflow is red.

**Go back.** Write `before` into the field and press "Run workflow". Nothing is built, so it takes a few minutes,
and everybody sees the earlier version at once. The name of any other version works too. What of the last 30 days
was brought there is kept, and at least the last five. The tables stay as they are: an earlier version works with
later ones (rule R17). When GitHub itself is the trouble, an owner does the same in Cloud Shell:

```
rodnapamet/deploy/google/show.sh rodnapamet-real before
```

**Change it** after a change in `deploy/google` with `up.sh rodnapamet-real`. The address need not be repeated.
Changed settings reach visitors as a new version does, a tenth of them first.

**Nothing else reaches it.** Google answers only at the address, so nobody comes past the front door. It asks for no
password: before the name leads there, whoever knows its number can already open it.

## What it writes down

Each page that somebody opens and each request to the API is one line, and so is each piece of work of the worker.
A line has no names, no addresses and no words that somebody wrote or looked for
([ADR 0078](adr/0078-what-the-site-writes-down.md)). Google keeps the lines in Belgium for 30 days. To look at
them, an owner opens [Logs Explorer](https://console.cloud.google.com/logs) for the project, chooses the bucket
`programs`, and asks for one of these:

| What                          | Question                                                                   |
| ----------------------------- | -------------------------------------------------------------------------- |
| Pages that took over a second | `jsonPayload.page:* AND jsonPayload.milliseconds>1000`                     |
| Too much asked of the tables  | `jsonPayload.databaseTimes>20`                                             |
| Requests that broke           | `jsonPayload.broken:*`                                                     |
| All lines of one request      | `jsonPayload.trace="…"`, with the number from a line that is known already |
| What the worker gave up       | `jsonPayload.outcome="given up"`                                           |

`databaseMilliseconds` and `storageMilliseconds` say how long the request waited for the tables and for the files.
Questions that ran side by side are added up, so the sum can be longer than the whole request.
