---
sidebar_position: 11
title: Troubleshooting
icon: life-buoy
description: "Fix common problems on an instance."
share_description: "Fix common problems on a Faufil instance: certificate, emails, a stopped update, a full disk."
pastilles: [Auto-hébergement]
---

# Troubleshooting

First reflex: `./deploy/faufil status`, then `./deploy/faufil logs <service>`.

## The browser shows a certificate error {#le-navigateur-affiche-une-erreur-de-certificat}

Caddy did not get a certificate. Read `./deploy/faufil logs caddy`. Common causes:

- the `app.` or `api.` DNS does not point at the server yet (propagation can take an
  hour);
- port 80 or 443 is closed by the server's or host's firewall;
- too many failed attempts: Let's Encrypt temporarily blocks the domain. Fix the
  cause, then wait an hour.

## Faufil Coordination opens but shows "server unreachable" {#lapp-coordination-souvre-mais-affiche--serveur-injoignable-}

- `./deploy/faufil logs api`: the API may have refused to start because of an invalid
  variable. The message names it.
- Check that `https://api.your-domain/health` answers `{"status":"ok", …}`.

## Nobody receives emails {#personne-ne-reçoit-les-e-mails}

- Check `SMTP_*` in `deploy/.env`, then `./deploy/faufil logs api` while sending.
- Hosts sometimes block outgoing port 587 or 465: ask them to open it.
- Add your relay's SPF and DKIM records to the sender's domain, or messages end up
  in spam.

## The update stops on "git pull a échoué" {#la-mise-à-jour-sarrête-sur--git-pull-a-échoué-}

The folder holds local changes that touch the same files as the new version
(`deploy/Caddyfile` edited by hand, for example), or the instance is pinned to a
version. `git status` shows which. Nothing was changed, the old version is still
running. See [Update › Choose a version](/auto-hebergement/mise-a-jour#choisir-une-version).

If you had added a `tls` line to `deploy/Caddyfile` for an internal certificate, undo
it (`git checkout deploy/Caddyfile`), then follow
[Security › Use an internal certificate](/auto-hebergement/securite#utiliser-un-certificat-interne).

## The command stops on "Caddy refuse deploy/Caddyfile ou le certificat" {#la-commande-sarrête-sur--caddy-refuse-deploycaddyfile-ou-le-certificat-}

Caddy read its configuration again before restarting and refused it. Caddy's message,
just above, names the file or line at fault: a certificate missing from
`deploy/certs/`, a key that does not match the certificate, an error in
`deploy/Caddyfile`. Nothing was restarted, the running proxy keeps serving. Fix it, then
run the same command again.

## The update stopped on a migration {#la-mise-à-jour-sest-arrêtée-sur-une-migration}

The old version is still running. Read `./deploy/faufil logs migrate`. If the message
is unclear, open an [issue on GitHub](https://github.com/faufil/faufil/issues) with this log
(without `deploy/.env`).
To go back: [Update › Roll back](/auto-hebergement/mise-a-jour#revenir-en-arrière).

## The disk is filling up {#le-disque-se-remplit}

The administration's **Health** page estimates when it will be full. Positions are
the biggest table. Grow the disk before it is full. The **Data** page purges the whole
instance's position history at once, across all Operations: it is a reset, not a
selective cleanup.

## I lost Instance Manager access {#jai-perdu-laccès-gestionnaire-dinstance}

If another account is Instance Manager, it can give you the role back. Otherwise, add
`FAUFIL_INITIAL_INSTANCE_MANAGER_EMAIL=<your email>` to `deploy/.env` and run
`./deploy/faufil start` again: at
startup, if the instance has no Instance Manager left, that existing account becomes
one. Remove the line afterwards.
