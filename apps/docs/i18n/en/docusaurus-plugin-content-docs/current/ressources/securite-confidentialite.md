---
sidebar_position: 3
title: Security and privacy
icon: shield-check
description: Where the data goes, and who can see it.
share_description: "Where the data is kept, how sign-in works and who can see a position."
---

# Security and privacy

:::note
This page sums up the principles; the detailed framework (GDPR, legal bases) is
tracked in the Faufil repository.
:::

- **Self-hosted**: your data can stay entirely on your infrastructure.
- **Authentication**: magic link + optional 2FA (TOTP).
- **Retention**: positions have a retention period; beyond it, they are
  **anonymized**. See [Closing and data](/apres/cloture-et-donnees#conservation-et-anonymisation).
- **Immutable Journal**: no entry is deleted, and a manual entry keeps its author.
  See [Journal and export](/apres/journal-et-export).
- **Account deletion**: directly in the app, see
  [How do I delete my account?](/ressources/faq#comment-supprimer-mon-compte-).
