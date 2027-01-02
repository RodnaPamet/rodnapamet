# Putting the site on a server

A server gets four images. `deploy/Dockerfile` builds them from this repository.

| Image     | What it does                                            | Started as                                                                                 |
| --------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `site`    | Answers visitors on port 3000                           | itself                                                                                     |
| `worker`  | Delivers events: letters, pictures, whatever takes long | itself                                                                                     |
| `worker`  | Sets up the database, or brings its tables up to date   | `node packages/db/scripts/set-up.ts`, once before the new version of the others is started |
| `scanner` | Looks for harmful files, for the worker alone           | itself                                                                                     |
| `copier`  | Brings a locked copy of everything to a second company  | itself, every hour. It ends when it is done                                                |

[settings.md](settings.md) lists what each of them has to be told. The images contain no secret. The worker, the scanner and the copier have the same ones everywhere. The site has one of its own for each address: the pages are built with the places that files go to and come from.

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

The images of Node, ClamAV, rclone and PostgreSQL are named with their digest, so that they cannot change unnoticed
(rule R19). Dependabot proposes newer ones every week.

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

It sends a letter on trial to the mailbox of the team, and keeps the answers only if that works.

The worker sleeps at first. `deploy/google/worker.sh rodnapamet-test on` wakes it, and `off` sends it to sleep
again. Awake it costs about eleven cents an hour, which is 80 dollars a month, so wake it for a trial only. What
came in meanwhile waits for it ([ADR 0076](adr/0076-worker-and-files-at-google.md)).

**Change a key to the files** that somebody may have seen: `deploy/google/key.sh rodnapamet-test uploads new`,
and the same with `files` and `downloads`. Then start everything anew with the version that it shows, which stands
at the bottom of every page: `deploy/google/show.sh rodnapamet-test <version>`. At last delete the old key under
"Cloud Storage", "Settings", "Interoperability".

**Ask the worker something.** What stands in the instructions as `pnpm worker …` is at Google
`deploy/google/ask.sh rodnapamet-test …`, for example with `failures`, which lists what was given up.

**When something goes wrong,** Google writes to the account that made the site. What to do then stands in
[alarms.md](procedures/alarms.md), and also how to let each alarm ring on purpose, which somebody has to do once
before the real site opens. `ALARMS=somebody@example.org` before `up.sh` names another mailbox.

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

Then come the letters, which the next part explains. The worker wakes by itself here.

**Let it send letters.** The French company Scaleway sends them
([ADR 0079](adr/0079-letters-of-the-real-site.md)). The first 300 a month are free, and a thousand more cost
25 cents. Begin a few days early: until Scaleway has checked the name, up to two days may pass.

1. Open an account at [Scaleway](https://console.scaleway.com), and in it a project `rodnapamet`. Choose
   "Transactional Email" there, and the plan that costs nothing by itself.
2. Add the domain `pisma.rodnapamet.bg`. The letters get a name of their own, so the mailboxes of
   `rodnapamet.bg` go on working as they do today.
3. Scaleway now shows what the name has to say about itself. Give these four records to whoever looks after
   `rodnapamet.bg`:

   | Name                 | Type | Value                                            | What it does                                                         |
   | -------------------- | ---- | ------------------------------------------------ | -------------------------------------------------------------------- |
   | `pisma`              | TXT  | `v=spf1 include:_spf.tem.scaleway.com -all`      | SPF: only Scaleway may send from this name                           |
   | as Scaleway shows it | TXT  | as Scaleway shows it                             | DKIM: with it a mailbox checks that nobody has changed the letter    |
   | `_dmarc.pisma`       | TXT  | `v=DMARC1; p=reject`                             | DMARC: whatever fails both checks is a forgery, and is to be refused |
   | `pisma`              | MX   | `blackhole.tem.scaleway.com.` with the number 10 | Some mailboxes trust no name that can not receive letters            |

   Scaleway suggests a milder value for DMARC. Ours may be strict, because nobody else sends from this name.

4. Under "IAM" make an application `site`, let it send letters in this project and nothing else, and make a key for
   it. Its secret is shown only once.
5. Run `rodnapamet/deploy/google/letters.sh rodnapamet-real` in Cloud Shell, and answer:

   | Question                | Answer                                                   |
   | ----------------------- | -------------------------------------------------------- |
   | The server              | `smtp.tem.scaleway.com`                                  |
   | The address             | `sait@pisma.rodnapamet.bg`                               |
   | The name to sign in     | the number of the project at Scaleway ("Project ID")     |
   | The password            | the secret of the key                                    |
   | The mailbox of the team | the one that the team reads, such as `dom@rodnapamet.bg` |

6. Open the letter that now comes to the team. It says where your mail program shows whether it trusts the name. All
   three, SPF, DKIM and DMARC, have to say PASS before members get letters. Then send one to a mailbox at abv.bg,
   with its address behind the same command: `letters.sh rodnapamet-real <address>`. It asks nothing then.

What somebody answers to a letter reaches the mailbox of the team. What is sent to `sait@pisma.rodnapamet.bg` itself
is lost. Scaleway stops sending to a mailbox that does not exist. Its page "Blocklists" shows which, and there one is
freed again.

**Keep a copy outside Google.** Once a day a program brings everything to Scaleway, and locks it first
([ADR 0081](adr/0081-a-copy-with-a-second-company.md)). It needs the account at Scaleway that the letters have too. In
the beginning it costs less than a euro a month ([capacity.md](capacity.md) says what it costs when the archive is
large). Do it before the first real member comes:

1. Make a key for yourself at [Scaleway](https://console.scaleway.com/iam/api-keys), and let it end after an hour.
2. Run `rodnapamet/deploy/scaleway/up.sh rodnapamet-real` in Cloud Shell, and give it both halves of that key.
3. It lists what it will make: a project with the name of ours, a bucket in Paris, and an account for the program.
   Type `yes`.
4. **It shows the key that opens the copies. Write it down outside Google,** on paper or in a password safe, and give
   it to a second person. Without it nobody can read a copy, not even Scaleway. Then type it from there.
5. It tries the place, and then goes on with Google's `up.sh`, which makes the program. That asks for `yes` once more.

Within an hour the first copy is on its way. If none comes to its end for six hours, an alarm rings. Run the script again
after a change in `deploy/scaleway`. It keeps both keys. If somebody may have seen the key of the program, write
`new` behind the command, and at last delete the old one where the script says.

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

**Close it for a while,** and open it again:

```
rodnapamet/deploy/google/show.sh rodnapamet-real closed
rodnapamet/deploy/google/show.sh rodnapamet-real open
```

Everybody sees that it is closed. The first command also says how to get in with a password. Whatever version comes
meanwhile, it stays closed, and it opens only if it is well
([ADR 0082](adr/0082-a-site-that-is-closed-for-a-while.md)). Two alarms ring while it is closed. The test site can do
the same.

**Change it** after a change in `deploy/google` with `up.sh rodnapamet-real`. The address need not be repeated.
Changed settings reach visitors as a new version does, a tenth of them first.

**Nothing else reaches it.** Google answers only at the address, so nobody comes past the front door. Before the name
leads there, whoever knows its number sees that it is closed: that is how it begins.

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
