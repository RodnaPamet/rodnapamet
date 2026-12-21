# 0001. One TypeScript repository for web, app and services

- **Date:** 2026-12-21
- **Decided by:** Ivaylo (language, repository, public), session for step 1.1 (structure)
- **Status:** accepted

## Situation

Today's product is a PHP site, a PHP service and a Xamarin app in three repositories. They share no
code, so a rule such as "who may see this person" would have to be written three times.

## Decision

Everything lives in this public repository as one pnpm workspace, in strict TypeScript.

- `packages/domain` holds rules and imports nothing of ours. Other layers may import only what
  `LAYERS` in `eslint.config.js` allows; a wrong import fails lint.
- Workspaces export their TypeScript source. There is no build step between them, because Node 24,
  Vitest, Next.js and Metro all read TypeScript. That is why the compiler option
  `erasableSyntaxOnly` is on: enums and parameter properties would not survive.
- Every workspace has its own tests and its own coverage report.

## Other options

- **Separate repositories.** Changes to a contract would need several pull requests in the right order.
- **Turborepo or Nx.** Useful once builds are slow. `pnpm -r` is enough today.
- **Building each package to JavaScript.** Adds stale output and slower feedback, and nobody outside
  uses these packages.

## Consequences

The repository is public and its history is permanent, so rule G13 applies to every commit. Decide
again about a build tool when all checks together take longer than 10 minutes.
