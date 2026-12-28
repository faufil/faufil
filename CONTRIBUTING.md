# Contributing to Faufil

Faufil is early-stage: pre-first-release, single maintainer. Most of the core domain model is now
real code end-to-end (Command App, Field App and API): Organization/Operation role
matrices with invitations, Team/Asset/POI management, real-time position tracking,
messaging, zones and routing, history replay, GDPR retention. What is not built yet is listed in `README.md`,
"What is missing". Expect
breaking changes, and expect the process below to get heavier as the team grows.

## Before you write code

1. **Use the words the code already uses.** The domain types in `packages/domain` name
   every concept (Operation, Asset, Team, POI, Zone…); reuse those names rather than
   inventing synonyms. The French user-facing terms live in `packages/i18n`.
2. Work lands as **one GitHub issue → one pull request**, written test-first, not as
   large speculative blocks. Comment on the issue before starting so two people don't
   take the same one.

## Documentation language

Code, code comments and new contributor-facing documentation are written in **English**.
Some app and package READMEs are still in French and will be translated. The public
documentation site (`apps/docs`) is written in French first, with an English locale.

## Local setup

Prerequisites: Docker, [Volta](https://volta.sh) (it reads the Node and pnpm versions
pinned in `package.json`, no `volta pin` needed), and Xcode / Android Studio only if you
work on the Field App.

```bash
pnpm install
pnpm run setup      # checks Docker and ports, copies missing .env files, starts
                    # postgres/mqtt/maildev, waits for Postgres, runs the migrations
pnpm dev:web        # API on http://localhost:3002, Command App on http://localhost:5173
```

Write `pnpm run setup`: a bare `pnpm setup` is a built-in pnpm command that shadows the
script. The script is safe to re-run: it never overwrites an existing `.env`, and it does
not flag ports already held by its own containers. If a port is taken by something else
(5432 for Postgres, 1025 for the SMTP relay, a local mail bridge for instance), it says
which one and stops.

On first launch, the Command App opens a setup wizard that creates the first account.
Sign-in links are e-mailed; in development they land in maildev at
http://localhost:1080. To get a populated operation instead, start `pnpm dev:web`, then run
`pnpm run setup --demo --email=<admin> --password=<…>` with an account that has a
password.

`pnpm dev` starts every app at once, including the Field App's Metro bundler, which a
web-only contributor does not need: use `pnpm dev:web`.

## Tooling

- **Lint/format**: [Biome](https://biomejs.dev) — `pnpm lint`, `pnpm format`. One tool
  for both, replacing ESLint+Prettier. Formatting: no semicolons, tabs, single quotes
  (see the root `.editorconfig`/Biome config).
- **Unit/integration tests**: [Vitest](https://vitest.dev) for the API, the Command App
  and the packages; [Jest](https://jestjs.io) for the Field App. `pnpm test` runs both.
  Integration tests need the migrated Postgres and MQTT from the setup above.
- **End-to-end tests**: [Playwright](https://playwright.dev) for the Command App,
  [Maestro](https://maestro.mobile.dev) for the Field App. Pull requests do not run the
  Playwright suite: it runs every night on `main`, against a fresh database. Run the specs your change touches with
  `pnpm --filter @faufil/command test:e2e <file>` (prerequisites in `apps/command/README.md`).
- **Types**: `pnpm typecheck` (Turborepo-orchestrated across all packages/apps).

Run `pnpm lint && pnpm typecheck && pnpm test` before opening a PR. The maintainer runs
the same checks, and the ones below, before merging to `main`.

## Repository checks

Run these locally too; each one exits non-zero on what it refuses:

| Check | What it refuses |
|---|---|
| `scripts/check-migrations.sh` | Two migrations with the same number, or a journal that disagrees with the snapshots and SQL files (`drizzle-kit check`) |
| `scripts/check-file-size.mjs` | An `apps/**` or `packages/**` TypeScript file that grows past its size at the merge base (600 lines for a new file, 1000 for a test), or a PR adding more than 600 lines of code (tests, e2e, migrations and locales aside). Exceptions: `Taille:` lines in the PR description |
| `pnpm exec biome lint --only=complexity/noExcessiveCognitiveComplexity --changed --since=origin/main --error-on-warnings` | A function over 15 of cognitive complexity in a file the PR changes (exception: a reasoned `biome-ignore` on the function) |
| `scripts/check-field-design-system.mjs` | A raw React Native `Text`/`TextInput` or a hard-coded colour in `apps/field/src` |
| `pnpm test:scripts` | Regressions in `scripts/setup.mjs`, `scripts/check-file-size.mjs` and `scripts/ci-scope.mjs` |
| Field App release bundle | A module Metro cannot resolve in a production bundle |
| Migrations and integration tests | Run against a fresh Postgres and MQTT |

The PR description carries a `Doc:` line naming the `apps/docs` page(s) the change
updates, or `Doc: aucune`. The PR template already contains it.

When a file has to grow or the PR is too big, the description also carries
`Taille: <path> : <reason>` or `Taille: PR : <reason>`, one per line. Editing the
description re-runs the check, and the reviewer judges each reason.

## Code conventions

- `function` declarations over arrow functions.
- `Array<T>` over `T[]`.
- `thing ? 'x' : null` over `thing && 'x'`.
- Descriptive TypeScript type names.
- On existing-code changes: keep diffs minimal, don't reformat unrelated lines.

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org/) style (`feat:`, `fix:`,
`chore:`, `docs:`, …), matching existing history.

## Pull requests

- Keep PRs scoped to one ticket/concern — this repo explicitly avoids large speculative
  blocks of code (see "Before you write code" above); the same applies to review-sized
  chunks.
- If your change goes against how something is built today, say so in the PR
  description rather than silently changing it.
- A structural or hard-to-reverse change (domain model, permissions, data retention,
  public API, interoperability formats) starts as an issue, before any code. The pull
  request comes once the maintainer has agreed to the change there.

## Issues and pull requests on GitHub

Open issues in this repository: bugs, questions, ideas. Vulnerabilities go through
`SECURITY.md` instead.

Faufil is developed in the maintainer's working repository. This one receives a new
version from time to time, as one commit and one tag added on top of its history.
Nothing is developed or merged in this repository, so your pull request follows this
path:

1. You open the pull request here. The public checks run on it: lint, types, the tests
   that need no database, the documentation build and the sign-off of every commit.
2. The maintainer reads it, then runs what the public checks cannot: the integration
   tests against Postgres and MQTT, the migration check, the end-to-end tests and the
   Field App release bundle.
3. Once accepted, it enters the working repository as a single commit. You are its
   author (the first author if there are several, the others as `Co-authored-by`
   lines), every `Signed-off-by` line is kept, and a `Public-PR: faufil/faufil#<n>`
   line points back to your pull request.
4. The maintainer closes your pull request with a comment saying it was taken in.
   GitHub then shows it as closed rather than merged. The change comes back here with
   the next version.

Outside pull requests are on hold for now: none will be taken in before the
additional licence permission for the Field App ([`LICENSING.md`](LICENSING.md)) is in
force. You can still open one, and it will wait.

## Contributor licensing

All of Faufil's code is under a **copyleft** licence, the GNU AGPL v3.0 or later, with no
feature under another licence ([`LICENSING.md`](LICENSING.md)). Only managed
hosting, support and services are paid for. One thing is asked of contributors:
**sign off every commit** (`git commit -s`) under the
[Developer Certificate of Origin](https://developercertificate.org). You keep the
copyright on your contribution. A contribution to the code is licensed to everyone under
the AGPL. There is no separate agreement to sign.

The public documentation has its own licence. A contribution to its pages
(`apps/docs/docs`, `apps/docs/i18n`), screenshots or videos is licensed by you under
both CC-BY-SA 4.0 and the AGPL v3.0 or later
([`apps/docs/LICENSE.md`](apps/docs/LICENSE.md)), and signing off the commit gives both.
The pages are published under CC-BY-SA 4.0. The help built into the field app is made
from those pages and ships with the app under the AGPL. A change to the code of the documentation site
(configuration, components, scripts, styles) is under the AGPL, like any other code.

## Code of Conduct

Participation in this project is governed by `CODE_OF_CONDUCT.md`.

## Security issues

Do not open a public issue for a vulnerability — see `SECURITY.md`.
