# Security Policy

## Why this matters more than usual here

Faufil tracks the real-time position of field workers, some of whom may be part of
humanitarian or activist organizations. A position leak isn't an abstract privacy issue
for this project — it can reveal someone's affiliation, location, or movements in a way
that carries real physical risk. Treat any report touching position data,
authentication, cross-organization visibility, or the self-hosted deployment story with
that in mind, and we will too.

## Supported Versions

Security fixes go to the latest published release of Faufil. Older releases do not
receive them: update to the latest one. Before the first release, the only supported line
is the `main` branch.

| Version                  | Supported |
| ------------------------ | --------- |
| Latest published release | ✅        |
| Older releases           | ❌        |

## Reporting a Vulnerability

**Do not open a public GitHub issue for a security vulnerability.**

Email **hello@faufil.org** with:

- A description of the vulnerability and its potential impact.
- Steps to reproduce it (a minimal example, if you have one).
- Whether you believe it's already being exploited.

If GitHub's [private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing/privately-reporting-a-security-vulnerability)
is enabled on this repository by the time you read this, that channel works too and is
preferred — check the "Security" tab first.

You should get an acknowledgement within **5 business days**. Faufil is currently
maintained by one person, so response times won't match a funded security team's SLA —
if you haven't heard back after 5 business days, it's fair to follow up.

We don't currently run a bug bounty program.

### Coordinated disclosure

Please give us a reasonable window to investigate and ship a fix before any public
disclosure — for a project whose users may include people in physically sensitive
situations, an early public disclosure of a position-data or auth vulnerability isn't
just a PR problem, it's a safety problem for real people using self-hosted instances we
have no visibility into. We'll work with you on a disclosure timeline once we understand
the issue; we're not looking to stall indefinitely, just to give self-hosted operators a
chance to patch before details are public.

## Scope

**In scope:**

- This repository: `apps/api`, `apps/command`, `apps/field`, and all `packages/*`.
- The self-hosted install in `deploy/` (`./deploy/faufil`, its Compose file and Caddy
  configuration).
- Authentication, authorization, and permission-scoping logic (organization and
  operation roles, cross-organization visibility, tier gating).
- Handling of position and history data, including the anonymization of history after
  each organization's retention window.

**Out of scope (for now, until they exist in the repo):**

- Third-party self-hosted infrastructure Faufil depends on but doesn't ship (PostgreSQL,
  Mosquitto/EMQX, openrouteservice, TileServer-GL) — report those upstream, though we'd
  still like to know if a Faufil-specific misconfiguration makes an upstream issue worse.
- The TAK/CoT bridge, not built yet.
- The root `docker-compose.yml`: a development stack, not hardened on purpose.
- Social engineering, physical access to a deployment's server, and denial-of-service
  reports without a concrete exploitable weakness.

## A note for self-hosted operators

Because Faufil is designed to run fully self-hosted and off-grid,
we can't see or patch your instance for you. Subscribe to repository releases to be
notified of security fixes, and apply them promptly — especially for anything touching
position data or auth.
