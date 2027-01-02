# Settings of a running server

Each program reads its settings from the environment, once, when it starts. If one is missing or cannot be
right, the program ends at once and names all of them. It never prints what they contain, and their values
never belong in this repository. `packages/core/src/settings.ts` has the rules.

| Setting                   | Site  | Worker | What it is                                                                                                                                                                                                                                          |
| ------------------------- | ----- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                | yes   | yes    | `production` on a server. Anything but `development` and `test` counts as a server, also nothing                                                                                                                                                    |
| `APP_DATABASE_URL`        | yes   | yes    | Address of the database for the role `rodnapamet_app`, which answers people's requests                                                                                                                                                              |
| `SYSTEM_DATABASE_URL`     | yes   | yes    | The same for the role `rodnapamet_system`, for sign-in and the worker                                                                                                                                                                               |
| `RATE_LIMIT_SECRET`       | yes   |        | Random text, at least 32 characters, the same on all servers. It hides who is behind a counter                                                                                                                                                      |
| `LINK_SECRET`             | yes   | yes    | Random text, at least 32 characters, the same for the site and the worker. It signs the links in letters; after a change the links of the last day stop working, and the codes of consent slips can not be shown again (they still work)            |
| `SECOND_STEP_KEYS`        | yes   |        | Random text, at least 32 characters, the same on all servers. It encrypts the secrets of the authenticator apps: without it only recovery codes work, so keep a copy. To replace it, put the new text in front of the old one, with a space between |
| `STAGING_PASSWORD`        | test  |        | Only on a test site: the one password for everybody who may see it, at least 16 plain letters, digits and signs                                                                                                                                     |
| `CLOSED_PASSWORD`         | maybe |        | Closes the site for a while: everybody reads that it will soon open again, and only who knows this password gets in, at `/enter`. At least 16 plain letters, digits and signs                                                                       |
| `CALLER_HEADER`           | maybe |        | The header in which the program in front of the site says from which address somebody asks, in small letters. It has to overwrite what a visitor sends under that name. Without it the last address in `x-forwarded-for` counts                     |
| `VERSION`                 | made  | made   | Which version of the site this is. The image already has it, so nobody sets it. `/api/v1/health` answers it, and a test site shows it on every page                                                                                                 |
| `FILES_URL`               |       | yes    | Address of the storage for pictures and recordings, with `https`. It has to speak the language of Amazon S3                                                                                                                                         |
| `FILES_REGION`            |       | yes    | Where that storage is, in the words of whoever runs it                                                                                                                                                                                              |
| `FILES_BUCKET`            |       | yes    | The bucket in it                                                                                                                                                                                                                                    |
| `FILES_ACCESS_KEY_ID`     |       | yes    | The key to it: which one                                                                                                                                                                                                                            |
| `FILES_SECRET_ACCESS_KEY` |       | yes    | The key to it: the secret                                                                                                                                                                                                                           |
| `UPLOADS`                 | maybe | maybe  | Where files of members arrive before they are checked: `<address> <region> <bucket> <key id> <secret>`, with a space between                                                                                                                        |
| `DOWNLOADS`               | maybe |        | Where the files are that pages show, in the same words as `UPLOADS`. It is the bucket behind `FILES_BUCKET`, with a key that can only read                                                                                                          |
| `SCANNER_URL`             |       | maybe  | The virus scanner that looks at those files, ClamAV: `tcp://<host>:<port>`. The worker needs it as soon as it has `UPLOADS`                                                                                                                         |
| `SPEECH_PROGRAM`          | maybe | maybe  | The folder with the program that writes down what is said in a recording. The same on both, see below                                                                                                                                               |
| `SMTP_URL`                |       | yes    | The mail server: `smtps://<user>:<password>@<host>`, or `smtp://` if it encrypts only after a greeting. Nothing behind                                                                                                                              |
| `MAIL_FROM`               |       | yes    | Whose name letters carry, such as `Родна Памет <letters@…>`                                                                                                                                                                                         |
| `TEAM_MAILBOX`            |       | yes    | The mailbox that the team reads. Messages from the contact form go there, and answers to our letters too                                                                                                                                            |
| `STAGING_SMS_MAILBOX`     |       | test   | Only on a test site: a mailbox that gets each text message as a letter, because nobody sends real ones for us yet                                                                                                                                   |
| `GOOGLE_SIGN_IN`          | maybe |        | Lets people sign in with Google: `<client id> <client secret>`, with a space between                                                                                                                                                                |
| `APPLE_SIGN_IN`           | maybe |        | The same with Apple: `<client id> <team id> <key id> <key>`. The key is the text of Apple's `.p8` file without its first and last line and without line breaks                                                                                      |
| `SITE_URL`                | yes   | yes    | Address of the site, with `https`. Letters lead there, and so do Google and Apple                                                                                                                                                                   |

A server also refuses the values for development, addresses that lead to itself, a database without a
password, and words such as "change me". In an address, special characters of a password are written as in
other addresses: `/` as `%2F`, `@` as `%40`.

With `STAGING_PASSWORD` the browser asks for a name and a password before it shows anything; the name may be
anything. Only `/api/v1/health` and `/api/v1/ready` answer without it. An empty one is refused, so that a
test site is never open by mistake. The site for everybody does not have this setting.

With `CLOSED_PASSWORD` everybody gets a page that says so, with the status 503 that tells search engines to
come back later ([ADR 0082](adr/0082-a-site-that-is-closed-for-a-while.md)). The browser asks for the password only
at `/enter`. `/api/v1/ready` then says yes without asking the database. On a test site it replaces
`STAGING_PASSWORD` for as long as it is there.

Without `STAGING_SMS_MAILBOX` the codes for signing in with a telephone wait, and `pnpm worker failures` shows
them. Whoever reads that mailbox can sign in with any number, so it is for a test site only.

`UPLOADS` names a bucket for nothing else, with a key that opens nothing else: what lies in it comes from
strangers and nobody has looked at it yet. Browsers send straight to it, so the site has to be built with
`NEXT_PUBLIC_UPLOADS_URL=<address>/<bucket>/`, and the bucket has to let the pages of the site write to it (CORS:
`PUT` from `SITE_URL`). If the two addresses differ, the site does not start. Without the setting nobody can send
files, and everything else works.

`DOWNLOADS` leads visitors to pictures and recordings. The site has to be built with
`NEXT_PUBLIC_DOWNLOADS_URL=<address>/<bucket>/`, or no page can show one, and if the two addresses differ, the site
does not start. That address must not be a part of our own site: what lies there comes from strangers. Without the
setting pages show no files, and everything else works. The bucket has to let the pages of every site read from it
(CORS: `GET` from `*`), so that the programs of other libraries can show our pictures
([ADR 0050](adr/0050-items-for-other-libraries.md)). It keeps what was deleted from `originals/` for 30
days, and nothing longer than 35: [ADR 0040](adr/0040-originals-and-links.md).

`SPEECH_PROGRAM` is the whole path of a folder, and the image of the worker brings both, the folder and the setting:
`/usr/local/lib/speech`. It has to lie below `/usr`, because programs that read strangers' files see nothing else of
the server. The site never opens it. It only asks whether there is one, and without the setting nobody is offered that
a program writes. In the folder stand `bin/sherpa-onnx-vad-with-offline-asr`, `lib/libonnxruntime.so`,
`silero_vad.onnx`, `encoder.int8.onnx`, `decoder.int8.onnx`, `joiner.int8.onnx` and `tokens.txt`. The program needs
about one gigabyte of memory while it listens, and the worker lets only one listen at a time: [ADR
0057](adr/0057-a-program-writes-down-a-recording.md).

The scanner has to have the limits of `deploy/scanner/clamd.conf`, because ClamAV passes a file above its limits as
if it were harmless. It encrypts nothing, so it belongs on the same server as the worker or in a network of our
own. `node apps/worker/src/main.ts scanner` tells whether it is awake, and `… converters` whether the programs that
make smaller pictures and sound work and are locked in. While the worker looks at a file, that file lies in the
folder for temporary files, which needs 2 GB.

`node apps/worker/src/main.ts storage` puts small files of its own into both places for files, sends one as a
browser would, and removes them again. It names everything that the storage does otherwise than we rely on, so it
runs once after each change of a bucket, its rules or its keys. It does not try the addresses under which visitors
see a file, because the worker has no key for them.

Google and Apple send people back to `<SITE_URL>/api/v1/provider-visits/returns`. That address has to stand in
the settings of our application there, letter by letter. Without `GOOGLE_SIGN_IN` or `APPLE_SIGN_IN` the site
works, and refuses whoever wants to sign in that way.

`NEXT_PUBLIC_MEDIA_URL` and `SITE_URL` are public and also become part of the pages when the site is built. The
first says where films and photographs lie, and pages may load them from there only. The second is for search
engines and for links that people share. Without them the pages use the addresses of today's site.
`NEXT_PUBLIC_UPLOADS_URL` is the only other address to which pages may send anything, and
`NEXT_PUBLIC_DOWNLOADS_URL` the only other one from which they may show anything; without them there is none.

The site can be built without any of these. The worker ends by itself after `SIGTERM`, once the work it has
begun is done; give it 30 seconds.

## Setting up the database

`node packages/db/scripts/set-up.ts` is a third program, which runs before each new version
([deploy.md](deploy.md)). It makes the four roles and the database if they are missing, gives the roles the
passwords from these addresses, adds tables that are new, and brings the list of places
([places.md](places.md)) up to date. A second run changes only what differs. It has five
settings of its own, and only it may know the first two:

| Setting               | What it is                                                                             |
| --------------------- | -------------------------------------------------------------------------------------- |
| `ADMIN_DATABASE_URL`  | The administrator that the hosting company gave us, who may create roles and databases |
| `OWNER_DATABASE_URL`  | The role `rodnapamet_owner`, to whom the tables belong                                 |
| `APP_DATABASE_URL`    | As above                                                                               |
| `SYSTEM_DATABASE_URL` | As above                                                                               |
| `BACKUP_DATABASE_URL` | The role `rodnapamet_backup`, which reads every table and changes none                 |

`pnpm worker sealed` needs `OWNER_DATABASE_URL` too, for that one command
([urgent-legal-reports.md](procedures/urgent-legal-reports.md)). No running program gets it.

## The copy with a second company

`node apps/worker/src/copier.ts` is a fourth program. Every hour it copies what is new to a second company and
then ends ([ADR 0081](adr/0081-a-copy-with-a-second-company.md)). It needs `pg_dump` and `rclone`, which its
image has. All of its settings are required:

| Setting               | What it is                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------ |
| `BACKUP_DATABASE_URL` | As above                                                                                   |
| `BACKUP_SOURCE`       | Where our files lie, in the same five words as `UPLOADS`. Its key only needs to read       |
| `BACKUP_STORE`        | The place at the second company, in the same five words. Its key can not remove old copies |
| `BACKUP_KEY`          | Locks everything before it leaves: at least 32 characters. Without it no copy can be read  |

`BACKUP_KEY` is the only thing that opens the copies. It has to lie somewhere else too, outside the company
that runs the site and outside the second one.

## On your own computer

`pnpm dev` and `pnpm worker` need no settings. They use the database of `pnpm db:start` and the storage of
`pnpm files:start`. The worker also wants a mail server: `pnpm mail` is one that shows the letters and
delivers none. Files that somebody sends wait for a virus scanner: `pnpm scanner` is one that knows only the
harmless file with which people try scanners.
