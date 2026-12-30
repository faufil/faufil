---
sidebar_position: 3
title: Installation
icon: power
description: "Install the instance and create the first account."
share_description: "Install a Faufil instance on your server in a few commands, then create the first Instance Manager account."
pastilles: [Auto-hébergement]
---

# Installation

Allow about twenty minutes, a few of them waiting for the images to build. Run every
command on the server.

## 1. Get Faufil {#1-récupérer-faufil}

```bash
sudo mkdir -p /opt/faufil && sudo chown "$USER" /opt/faufil
git clone https://github.com/faufil/faufil.git /opt/faufil
cd /opt/faufil
```

To install a specific version rather than the latest, add `git checkout <version>`
(the list is in the [repository's Releases](https://github.com/faufil/faufil/releases)).

## 2. Create the configuration {#2-créer-la-configuration}

```bash
./deploy/faufil init
```

This creates the `deploy/.env` file and generates its secrets (session key, database
and MQTT passwords). Run again on an existing file, it fills in empty or missing
secrets and leaves every other value as it is.

Open it and fill in the lines marked `TO FILL IN`:

```bash
nano deploy/.env
```

| Variable | Example | Role |
|---|---|---|
| `FAUFIL_DOMAIN` | `faufil.my-org.org` | Gives `app.faufil.my-org.org` and `api.faufil.my-org.org` |
| `ACME_EMAIL` | `admin@my-org.org` | Address Let's Encrypt warns about certificate problems |
| `SMTP_HOST` / `SMTP_PORT` | `smtp.my-host.com` / `587` | Email relay |
| `SMTP_USER` / `SMTP_PASSWORD` | | SMTP credentials |
| `SMTP_FROM` | `Faufil <faufil@my-org.org>` | Email sender |

To use two names that don't follow the `app.` and `api.` form, set `FAUFIL_APP_HOST`
and `FAUFIL_API_HOST` instead of `FAUFIL_DOMAIN`. Everything else is optional. The full
list is in the [Configuration reference](/auto-hebergement/configuration).

:::warning Keep a copy of `deploy/.env`
This file holds your instance's secrets. Keep a copy off the server (password
manager, encrypted vault). Never publish it.
:::

## 3. Start {#3-démarrer}

```bash
./deploy/faufil start
```

A required line left empty stops the command, which names it. On first start, Faufil
builds its images from source, applies the database migrations, then starts every
service. Caddy then gets the HTTPS certificates.

Check:

```bash
./deploy/faufil status
```

Every service must be `Up` (`healthy` for the API and the database), except
`migrate`, which stops with `Exited (0)` once the migrations are applied.

From your computer, `https://api.your-domain/health` must answer
`{"status":"ok", …}`.

## 4. Create the first account {#4-créer-le-premier-compte}

While no account exists, the API writes to its log a link that opens the setup screen
with a setup token:

```bash
./deploy/faufil logs api | grep '\[setup\]'
```

Open this link (`https://app.your-domain/setup#token=…`) in a browser. The **Welcome to
Faufil** screen opens with the **Setup token** already filled in. Without this token,
nobody can create the first account, even by opening the address before you. The token
changes each time the API restarts. To set a fixed one, put `FAUFIL_SETUP_TOKEN`
(16 characters or more) in `deploy/.env`. Then fill in:

- **Your account**: your name, your email and a password of at least 8 characters;
- **Your Organization**: its name and its tag, a short and unique name.

Click **Continue**, choose the Organization's activity (**General** by default), then click
**Create the Organization**. You are then signed in to Faufil. This
account is Admin of the Organization and **Instance Manager**: it has access to the
administration of the whole instance.

The screen closes as soon as an account exists: nobody can open it again after you.

## Next {#et-ensuite}

- [Connect the apps](/auto-hebergement/applications) of your team.
- Check that the [backup](/auto-hebergement/sauvegardes) runs, and copy it off the
  server.
- Read the [Security](/auto-hebergement/securite) page.
