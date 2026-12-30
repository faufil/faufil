---
sidebar_position: 2
title: Requirements
icon: info
description: "The server, domain name and email sending you need."
pastilles: [Auto-hébergement]
---

# Requirements

Gather these three things before you start.

## 1. A server {#1-un-serveur}

- 64-bit **Linux** (Debian 12 or Ubuntu 24.04 recommended), with `root` or `sudo`
  access.
- **Docker** and the **Docker Compose** v2 plugin. On Debian or Ubuntu, the official
  method is at [docs.docker.com/engine/install](https://docs.docker.com/engine/install/).
  Check:

  ```bash
  docker --version
  docker compose version
  ```

- **git** (`apt install git`).
- **Size**: 2 cores, 4 GB of memory and 40 GB of disk are enough to start. On a
  machine of that size, the first image build takes about 4 minutes. A new instance at
  rest uses about 0.5 GB of memory, and its images about 9 GB of disk. The space taken
  by positions depends on how many people you track and for how long: once the
  instance runs, the administration's Health page shows the trend.

### GDAL and space for linked layers {#gdal-et-lespace-des-calques-liés}

The API image includes **GDAL** (version 3.8 or later): it reads the files and mapping
services imported into layers (GeoJSON, KML, GeoPackage, zipped shapefile, WFS, ArcGIS,
Overpass). There is nothing to install: it adds about **290 MB** to the image, within
the 40 GB of disk.

A source with more than 2,000 features becomes a **linked layer**: Faufil converts it
into a PMTiles file kept on the server's disk, in the `layers/` folder next to the
uploaded images (`UPLOADS_DIR`). Expect a few hundred KB to a few hundred MB per linked
layer, depending on the source. A refresh writes the new file next to the old one and
only replaces it once the conversion is done: plan room for two versions of the
largest layer.

## 2. A domain name {#2-un-nom-de-domaine}

Two names must point to the server's public IP address:

| DNS record | Type | Value |
|---|---|---|
| `app.your-domain` | `A` (and `AAAA` for IPv6) | Server IP |
| `api.your-domain` | `A` (and `AAAA` for IPv6) | Server IP |

Ports **80** and **443** of the server must be open from the internet: Caddy needs
them to get HTTPS certificates (Let's Encrypt). No other port should be.

Check from your computer:

```bash
dig +short app.your-domain
dig +short api.your-domain
```

Both must answer with the server's IP.

:::note Without internet access
For an instance on a closed network (offline box), Let's Encrypt does not work. See
[Security › Without internet access](/auto-hebergement/securite#sans-sortie-internet).
:::

## 3. An email sending account (SMTP) {#3-un-compte-denvoi-de-mails-smtp}

Faufil sends emails: sign-in links, invitations, password resets. You need an SMTP
relay: your email host's, or a transactional email service. Write down:

- the host and port (often `587`, or `465` for direct TLS);
- the username and password;
- the sender address, for example `Faufil <faufil@your-domain>`.

Without working SMTP, nobody can receive an invitation.
