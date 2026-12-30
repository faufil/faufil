---
sidebar_position: 4
title: Connect the apps
icon: smartphone
description: "Point the Coordination App and the Field App at your server."
pastilles: [Auto-hébergement]
---

# Connect the apps

## Faufil Coordination {#app-coordination}

Nothing to install: it is a web application. Each person opens
`https://app.your-domain` in a recent browser (Chrome, Edge, Firefox, Safari). The
USB connection to Meshtastic trackers needs Chrome or Edge.

To bring people in, invite them from Faufil Coordination: see
[Administration › Bringing participants in](/app-coordination/administration).

## Field App {#app-terrain}

There is no app to build: your team uses the same Field App as the project's instance. It is a
test version, on Google Play (in Europe) and on TestFlight. Each person points it at your server
once, before signing in:

1. Install Faufil Terrain from
   [field.faufil.org/install](https://field.faufil.org/install).
2. On the sign-in screen, tap **Use another server**.
3. Choose **My server** and enter `api.your-domain`. The app adds `https://`.
4. Tap **Use this server**. The app checks that the address answers like a Faufil
   server, then goes back to the sign-in screen.
5. Sign in with the account received by invitation.

The app keeps this choice. It can be changed from the same link, after signing out.

### Operation links and QR codes {#les-liens-et-qr-codes-dopération}

An Operation's QR code carries your server's address. A phone that scans it asks
whether to switch to that server, then opens the screen to join the Operation: one
scan is enough, with no address to type. The Field App will not switch server while
tracking or during a solo outing.

### A server on the local network {#un-serveur-sur-le-réseau-local}

The Field App has a **Local box** profile, for a server without a domain name reached
in `http://` by its IP address on site (a box in a vehicle, for example). It does not
work with this installation yet: Caddy redirects `http://` to HTTPS, and the API
refuses the requests this profile sends. Without internet, use an internal
certificate: see
[Security › Without internet access](/auto-hebergement/securite#sans-sortie-internet).

### Notifications {#notifications}

No push notifications on a self-hosted instance, on Android or iPhone. The app gets
news while it is open, and catches up when you come back to it. Background location
tracking works on both.
