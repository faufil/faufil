---
sidebar_position: 1
slug: /auto-hebergement
title: Overview
icon: server
description: "Install Faufil on your own server."
share_description: "Install Faufil on your own server: what the instance contains, how it differs from the project's instance, and the steps of the guide."
pastilles: [Auto-hébergement]
---

# Host your own Faufil instance

Faufil is free software (AGPL), and its [code is public](https://github.com/faufil/faufil). You can install it on your
own server at no cost. Your data stays on that server, and the Faufil project has no access
to it.

This guide goes from installation to a running instance, then explains how to update
and administer it. Being able to log in to a server over SSH and copy commands is
enough.

## What you get {#ce-que-vous-obtenez}

A single machine runs everything, with Docker Compose:

| Service | Role |
|---|---|
| **Faufil Coordination** | The web coordination application, at `https://app.your-domain` |
| **API** | The Faufil server, at `https://api.your-domain`, used by Faufil Coordination and the Field App |
| **Caddy** | The HTTPS entry point. Gets and renews certificates on its own |
| **PostgreSQL** | The database (with PostGIS and TimescaleDB) |
| **MQTT** | The internal bus for real-time positions |
| **ntfy** | Android notification server without Google (UnifiedPush). The Field App does not use it yet |
| **node-exporter** | Machine metrics, for the administration's Health page |
| **Backup** | Daily copy of the database |
| **Scheduled tasks** | Purges, statistics, end of Operations |

## How it differs from the project's instance {#ce-qui-diffère-de-linstance-du-projet}

What self-hosting does not do today:

- **No push notifications**, on Android or iPhone. On iPhone they go through Apple
  with a key that stays on the project's instance. On Android, the route without
  Google (UnifiedPush) is not wired into the Field App yet. The app gets news while it
  is open, and catches up when you come back to it.
- **HTTPS required for the Field App.** The "Local box" profile, which reaches a
  server in `http://` on the local network, does not work with this installation yet.
  See [Connect the apps](/auto-hebergement/applications#un-serveur-sur-le-réseau-local).
- **Third-party base maps.** Maps come from public providers (OpenFreeMap, Esri,
  OpenTopoMap). Devices that show the map send them their IP address and the area on
  screen. You can serve your own tiles, see [Options](/auto-hebergement/options).
- **No address search.** The geocoder (Photon) is not included. See
  [Options](/auto-hebergement/options).
- **No routing by default.** openrouteservice is provided as an option.
- **No TAK bridge.** No instance has one yet.

## The path {#le-parcours}

1. [Requirements](/auto-hebergement/prerequis): a server, a domain name, an email
   sending account.
2. [Installation](/auto-hebergement/installation): a few commands, then the screen
   that creates the first account.
3. [Connect the apps](/auto-hebergement/applications): Faufil Coordination and the Field App.
4. [Update](/auto-hebergement/mise-a-jour)
5. [Administer](/auto-hebergement/administration): accounts, Organizations,
   monitoring.
6. [Back up and restore](/auto-hebergement/sauvegardes)
7. [Security](/auto-hebergement/securite): what you need to know as the person in
   charge of the instance.
8. [Configuration reference](/auto-hebergement/configuration)
9. [Troubleshooting](/auto-hebergement/depannage)

## Getting help {#obtenir-de-laide}

Ask your questions in the [issues of the Faufil repository](https://github.com/faufil/faufil/issues), on GitHub. They are
public: do not include secrets or data from your instance.

Report a security vulnerability privately, as explained in
[SECURITY.md](https://github.com/faufil/faufil/blob/main/SECURITY.md).
