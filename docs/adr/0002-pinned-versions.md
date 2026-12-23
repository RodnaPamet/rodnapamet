# 0002. Exact versions, and what must change before some can move

- **Date:** 2026-12-21
- **Decided by:** session for step 1.1
- **Status:** accepted

## Situation

Several tools released a new major version that others do not support yet. A range such as `^7.0.0`
would pull one of them in on any day.

## Decision

Every version is exact. Versions used by more than one workspace are in the catalog in
`pnpm-workspace.yaml`. A version must be at least two days old before pnpm installs it.

| Package                                    | Pinned | Newest                 | It can move when                                                                                                                         |
| ------------------------------------------ | ------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| typescript                                 | 6.0.3  | 7.1.2                  | typescript-eslint and Expo support version 7. typescript-eslint 8.76 requires below 6.1                                                  |
| react, react-dom                           | 19.3.0 | 19.3.1                 | the React Native version in Expo's current SDK uses it, because React must be the same everywhere                                        |
| prisma, @prisma/client, @prisma/adapter-pg | 7.10.1 | 8 (release candidate)  | version 8 is final and its adapter passes the tests in `packages/db`                                                                     |
| @playwright/test                           | 1.63.0 | 1.66.1                 | somebody moves it by hand with the image of the browsers in ci.yml and nightly.yml, and makes the approved pictures again if they differ |
| node                                       | 24     | 26 (long-term support) | a session moves .nvmrc, the images and @types/node together and every check passes; 24 is supported until April 2028                     |

Dependabot proposes the other updates every week.

## Other options

- **Ranges plus a lock file.** The lock file protects installs, but every regeneration moves
  everything at once.

## Consequences

Updates are deliberate and arrive as pull requests that run all checks. Someone has to look at this
table when Dependabot reports one of its rows.
