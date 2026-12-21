# 0003. Who may see a row is decided in the database

- **Date:** 2026-12-21
- **Decided by:** session for step 1.5
- **Status:** accepted

## Situation

The most serious mistake this product can make is to show a living person to a stranger. Checks in
the application help only where somebody remembered to write them.

## Decision

PostgreSQL refuses the row itself, with row-level security on every table.

- **Three roles.** `rodnapamet_owner` runs migrations, `rodnapamet_app` answers people's requests,
  `rodnapamet_system` is for the worker and sign-in. None can step around the policies, not even the owner.
- **The setting says who, the role says what.** `withViewer` writes the member's id into
  `app.user_id` for one transaction. Forgetting it means "nobody", and nobody sees nothing.
- **No other way in.** `packages/db` exports `withViewer` and `withSystem`, not the client. Lint
  refuses raw SQL and database drivers everywhere else.
- **New tables cannot be forgotten.** Tests read the list of tables from the database. A table fails
  without forced policies (R4), without a planted row that a stranger cannot reach (R5), or without
  a statement on what happens to its personal data (R18).
- **Migrations** are SQL written by hand in Prisma's folder format and applied by `prisma migrate
deploy`, because Prisma cannot express roles, rights and policies. A test compares the result with
  `schema.prisma`, so the typed client cannot drift from it.

## Other options

- **Checks only in the application.** One forgotten condition is a leak.
- **One role and a setting such as `app.is_admin`.** Any injected SQL could switch it on.

## Consequences

- Every request that reads data runs in a transaction, which costs two extra round trips.
- `INSERT ... RETURNING` needs the right to read. Members cannot read the outbox or the audit log, so
  those rows are added with `createMany`.
- The planner cannot use text indexes under these policies. Search therefore gets its own tables with
  public fields only (roadmap, section 4).
