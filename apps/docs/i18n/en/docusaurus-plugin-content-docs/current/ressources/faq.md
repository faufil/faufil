---
sidebar_position: 1
title: FAQ
icon: circle-question-mark
description: The questions we're asked most.
share_title: "Frequently asked questions"
share_description: "Questions about Faufil that do not have their own page."
questions: 3
---

# FAQ

The questions that don't have their own page. For the rest, follow the sections: for example
[Statuses and Pause](/equipe/statuts-et-pause) to hide your position, or
[Closing and data](/apres/cloture-et-donnees) for how long data is kept.

## Account {#compte}

### Do I need one account per Organization? {#faut-il-un-compte-par-organisation-}

No. You keep a **single identity** across all your Organizations.

### How do I download my data? {#comment-télécharger-mes-données-}

In Faufil Coordination, **Settings › My data › Download my data**. In the Field App, **More ›
Account and data › Download my data** opens the same page in the browser.

The zip holds your profile, your positions, your messages, your assignments and your alerts. The
details are in [Download my data](/app-coordination/connexion#télécharger-mes-données).

### How do I delete my account? {#comment-supprimer-mon-compte-}

Directly in the app, **Field App and Faufil Coordination alike**, from the account settings.
There is no need to go through the Faufil team.

A warning screen reminds you that the action is **immediate and irreversible**, then you
confirm.

:::reperes[What happens]

- **Deleted** Your account: email, name, credentials, sessions.
- **Closed** Your current assignments.
- **Anonymized** Your position history. The rows remain, without your identity.
- **Kept** Your manual Journal entries stay attributed to you, for accountability.

:::

- **Special case**: deletion is refused if you are the **last Admin of an Organization** that
  has other members. Name another Admin first.
- If you **can no longer sign in**, a web page for a manual request is still available.

## Free software {#logiciel-libre}

### Is the code public? {#le-code-est-il-public-}

Yes, on [GitHub](https://github.com/faufil/faufil), under the GNU AGPL. You can use it, modify it and redistribute it. If you
offer a modified version to other people over a network, you must give them access to its code.

The Field App uses a proprietary location module that this licence does not cover. The details are in
[LICENSING.md](https://github.com/faufil/faufil/blob/main/LICENSING.md).

### Can I install Faufil on my own server? {#puis-je-installer-faufil-sur-mon-serveur-}

Yes, at no cost. You need a Linux server with Docker, a domain name and an email sending account.
See [Host your own instance](/auto-hebergement), and [how it
differs](/auto-hebergement#ce-qui-diffère-de-linstance-du-projet) from the project's instance.

### How do I report a bug or suggest an idea? {#comment-signaler-un-défaut-ou-proposer-une-idée-}

In the app: **Send feedback** in Faufil Coordination, **More › Report a problem** in the Field App.
Or open an [issue on GitHub](https://github.com/faufil/faufil/issues). It is public: do not include names, positions or
screenshots of a real Operation.

For a security vulnerability, do not open an issue. Write to
[hello@faufil.org](mailto:hello@faufil.org) or send a
[private report on GitHub](https://github.com/faufil/faufil/security/advisories/new).

### Can I contribute code? {#puis-je-proposer-du-code-}

Not yet: no outside code contribution is taken in for now. The reasons and the process are in
[CONTRIBUTING.md](https://github.com/faufil/faufil/blob/main/CONTRIBUTING.md).
