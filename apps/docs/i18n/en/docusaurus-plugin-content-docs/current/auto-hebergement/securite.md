---
sidebar_position: 8
title: Security
icon: shield
description: "Protect the server and its data."
share_title: "Instance security"
share_description: "Protect a Faufil instance's server and data: what is already done, what is left to you, and the GDPR."
pastilles: [Auto-hébergement]
---

# Security

When you self-host, **you are responsible** for the instance and the data it holds:
people's positions. This page says what the installation package does for you, and
what remains yours to do.

## Already done {#ce-qui-est-déjà-fait}

- **HTTPS everywhere**: Caddy is the only service reachable from the internet, on
  ports 80 (redirect) and 443.
- **Database, MQTT, API, node-exporter** publish no port: they are only reachable
  from Docker's internal network.
- **Secrets generated** at installation: session key, database and MQTT passwords. No
  default password.
- **Authenticated MQTT**: the position bus refuses anonymous connections.
- **No public sign-up**: every account comes from an invitation.
- **Rate limiting** on sign-in and password reset attempts.
- **Protected outgoing calls**: when a layer is imported from an address (GeoJSON file,
  WFS, ArcGIS, Overpass, VRT), the server only accepts public `http` or `https`
  addresses. After DNS resolution, and at every redirect, it refuses private, local and
  link-local addresses and those of the server itself (including `169.254.169.254`,
  the hosting providers' metadata endpoint). The download size (200 MB) and duration
  (2 minutes) are capped. As a result, a source that only exists on your internal
  network can't be imported by its address. Upload the file instead.

## Yours to do {#ce-qui-reste-à-votre-charge}

- **Update** Faufil, the system and Docker. See [Update](/auto-hebergement/mise-a-jour).
- **Firewall**: open only 22 (SSH), 80 and 443. Example with `ufw`:

  ```bash
  sudo ufw allow 22/tcp && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp
  sudo ufw enable
  ```

  Beware: Docker bypasses `ufw` for the ports it publishes. One more reason never to
  add `ports:` to internal services.
- **SSH**: key-based login, password login disabled.
- **Disk encryption**: turn it on at the server or host level if your risk analysis
  calls for it. Faufil does not encrypt the database itself.
- **Off-server backups**, tested. See [Backups](/auto-hebergement/sauvegardes).

## Your GDPR obligations {#vos-obligations-rgpd}

Your organization is the **data controller** for your instance's data: the Faufil
project receives and sees nothing. Continuous position tracking usually calls for a
data protection impact assessment (DPIA): it is yours to carry out, for your context.

Each person can delete their account and download their data themselves, with
"Download my data" in both Faufil Coordination and the Field App.

## Without internet access {#sans-sortie-internet}

On a closed network, Let's Encrypt cannot issue a certificate. Use an internal
certificate authority: see
[Use an internal certificate](#utiliser-un-certificat-interne) below.

The Field App also has a "Local box" profile, in HTTP on the local network. It does not
work with this installation yet, see
[Connect the apps](/auto-hebergement/applications#un-serveur-sur-le-réseau-local).

For a box that must also show maps without internet, see
[Options › Base map served by the instance](/auto-hebergement/options#fond-de-carte-servi-par-linstance).

### Use an internal certificate {#utiliser-un-certificat-interne}

1. Create an internal certificate authority, for example with `mkcert`, and install its
   root certificate on every computer and phone.
2. Have it sign a certificate that covers both names of the instance
   (`app.<domain>` and `api.<domain>`, or `FAUFIL_APP_HOST` and `FAUFIL_API_HOST`):

   ```bash
   mkcert -cert-file deploy/certs/cert.pem -key-file deploy/certs/key.pem \
     app.my-org.local api.my-org.local
   ```

3. In `deploy/.env`, give the names of both files, without a path:

   ```bash
   FAUFIL_TLS_CERT=cert.pem
   FAUFIL_TLS_KEY=key.pem
   ```

4. Apply with `./deploy/faufil start`.
5. Check from a computer where the root certificate is installed:
   `curl https://api.my-org.local/health` must answer without a certificate error.

Don't edit `deploy/Caddyfile`: `git pull` would refuse the next update. The
`deploy/certs/` folder is not tracked by git. To renew the certificate, replace both
files and run `./deploy/faufil start` again. Without `FAUFIL_TLS_CERT`, Caddy goes back to
Let's Encrypt.

Before restarting the proxy, `start` and `update` have Caddy read the configuration.
If a file is missing or the `Caddyfile` is invalid, the command stops on "Caddy refuse
deploy/Caddyfile ou le certificat", with Caddy's message, and the running proxy keeps
serving.
