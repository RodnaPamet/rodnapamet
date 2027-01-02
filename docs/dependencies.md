# Packages from others

Every package that we take from others is a door into our site, so each needs a reason. If you add one, write
here why we do not do the work ourselves; `dependencies.test.ts` compares this list with every `package.json`.
Which versions we use and when we move to newer ones is in [ADR 0002](adr/0002-pinned-versions.md).

| Package                              | Where                                      | Why                                                                                                                                             |
| ------------------------------------ | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `next`                               | `apps/web`                                 | The site itself: addresses, pages that arrive ready to read, and the API                                                                        |
| `next-intl`                          | `apps/web`                                 | Every page and address in Bulgarian and English, and plurals that are right in both                                                             |
| `react`                              | `apps/web`                                 | Pages are built from its components, and the app will be too                                                                                    |
| `react-dom`                          | `apps/web`                                 | Turns these components into HTML                                                                                                                |
| `zod`                                | `packages/contracts`, `packages/core`      | Checks everything that comes from outside, and gives the same shape to TypeScript and OpenAPI                                                   |
| `@opentelemetry/api`                 | `packages/db`, `packages/core`, `apps/web` | Says when a piece of work begins and ends, in the words that Next.js uses for its own. The root has it too, so that there is one vitest for all |
| `@opentelemetry/sdk-trace`           | `apps/web`                                 | Hears of each piece of work of a request, so that the log says how long a page took                                                             |
| `@opentelemetry/context-async-hooks` | `apps/web`                                 | Keeps apart what belongs to which request while many are served at once                                                                         |
| `@aws-sdk/client-s3`                 | `packages/core`                            | Stores pictures and sound. All companies we may move to understand this way of storing                                                          |
| `@aws-sdk/s3-request-presigner`      | `packages/core`                            | Signs the addresses to which browsers and phones send files. From the same makers as the one above                                              |
| `bcrypt`                             | `packages/core`                            | Checks passwords from the site before this one, which Node cannot do. New ones are Argon2id                                                     |
| `jose`                               | `packages/core`                            | Checks the signatures of Google and Apple when somebody signs in with them                                                                      |
| `nodemailer`                         | `packages/core`                            | Sends letters over SMTP, so that we can change the company that delivers them                                                                   |
| `uqr`                                | `packages/core`                            | Draws the QR code for the app that gives the second step. A stranger's server must never see it                                                 |
| `prisma`                             | `packages/db`                              | Brings the database to its newest shape, here and on the server                                                                                 |
| `@prisma/client`                     | `packages/db`                              | Asks the database, and TypeScript knows the shape of each answer                                                                                |
| `@prisma/adapter-pg`                 | `packages/db`                              | Connects the two above and below                                                                                                                |
| `pg`                                 | `packages/db`                              | Speaks with PostgreSQL. Used alone where the roles of the database are made, before Prisma may in                                               |
| `maplibre-gl`                        | `packages/ui`                              | Draws the large map from our own files, once somebody opens it ([ADR 0029](adr/0029-the-large-map.md))                                          |
| `@fontsource-variable/alegreya`      | `packages/ui`                              | The font of the texts, from our own server, so that no other company learns who reads                                                           |
| `@fontsource/ponomar`                | `packages/ui`                              | The font of the old letters, for the same reason                                                                                                |

Our own tools use these. The site does not:

| Package                              | Where                                       | Why                                                                                                                                            |
| ------------------------------------ | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `typescript`                         | `tooling/coverage-gate`, `tooling/ratchets` | Reads our code as code, where searching for words would be wrong                                                                               |
| `istanbul-lib-coverage`              | `tooling/coverage-gate`                     | Puts the coverage reports of all packages together                                                                                             |
| `@formatjs/icu-messageformat-parser` | `tooling/ratchets`                          | Reads the texts in `messages/` the same way as next-intl                                                                                       |
| `yaml`                               | `tooling/ratchets`                          | Reads the workflows and the lock file                                                                                                          |
| `@maplibre/geojson-vt`               | `tooling/places`                            | Cuts borders and rivers into the squares of the map                                                                                            |
| `@maplibre/vt-pbf`                   | `tooling/places`                            | Writes these squares in the form that map programs read                                                                                        |
| `sharp`                              | `packages/core`, `tooling/textures`         | Makes the copies of pictures that members send ([ADR 0039](adr/0039-copies-for-the-pages.md)), and writes the cloth and parchment that we draw |

What only runs tests or formats code is under `devDependencies` and needs no line here.

## Before a package is let in

- pnpm never runs a program that a package brings for its own installation.
- A version must be two days old. A stolen package is usually found within hours. pnpm keeps to it while it
  chooses versions; `pnpm new-packages` looks at what a pull request brings into the lock file, and refuses
  anything that does not come from npm.
- GitHub compares each new package with the known security holes and the licences we accept, in the same job,
  "New dependencies".
- Every night `pnpm watch-problems` asks about holes that became known later ([ci.md](ci.md#every-night)).
