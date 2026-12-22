# Settings of a running server

Each program reads its settings from the environment, once, when it starts. If one is missing or cannot be
right, the program ends at once and names all of them. It never prints what they contain, and their values
never belong in this repository. `packages/core/src/settings.ts` has the rules.

| Setting                   | Site | Worker | What it is                                                                                                             |
| ------------------------- | ---- | ------ | ---------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                | yes  | yes    | `production` on a server. Anything but `development` and `test` counts as a server, also nothing                       |
| `APP_DATABASE_URL`        | yes  | yes    | Address of the database for the role `rodnapamet_app`, which answers people's requests                                 |
| `SYSTEM_DATABASE_URL`     | yes  | yes    | The same for the role `rodnapamet_system`, for sign-in and the worker                                                  |
| `RATE_LIMIT_SECRET`       | yes  |        | Random text, at least 32 characters, the same on all servers. It hides who is behind a counter                         |
| `FILES_URL`               |      | yes    | Address of the storage for pictures and recordings, with `https`. It has to speak the language of Amazon S3            |
| `FILES_REGION`            |      | yes    | Where that storage is, in the words of whoever runs it                                                                 |
| `FILES_BUCKET`            |      | yes    | The bucket in it                                                                                                       |
| `FILES_ACCESS_KEY_ID`     |      | yes    | The key to it: which one                                                                                               |
| `FILES_SECRET_ACCESS_KEY` |      | yes    | The key to it: the secret                                                                                              |
| `SMTP_URL`                |      | yes    | The mail server: `smtps://<user>:<password>@<host>`, or `smtp://` if it encrypts only after a greeting. Nothing behind |
| `MAIL_FROM`               |      | yes    | Whose name letters carry, such as `Родна Памет <letters@…>`                                                            |

A server also refuses the values for development, addresses that lead to itself, a database without a
password, and words such as "change me". In an address, special characters of a password are written as in
other addresses: `/` as `%2F`, `@` as `%40`.

`NEXT_PUBLIC_MEDIA_URL` and `SITE_URL` are different: they are public and become part of the pages when the
site is built. Without them the site uses the addresses of today's site.

The site can be built without any of these. The worker ends by itself after `SIGTERM`, once the work it has
begun is done; give it 30 seconds.

## On your own computer

`pnpm dev` and `pnpm worker` need no settings. They use the database of `pnpm db:start` and the storage of
`pnpm files:start`. No mail server is started yet: that comes with the first letter, in step 3.1.
