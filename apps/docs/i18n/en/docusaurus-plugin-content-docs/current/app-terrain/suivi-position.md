---
app: true
sidebar_position: 4
title: Position tracking
icon: locate-fixed
description: What the phone shares, and when.
motsCles: [GPS, location, geolocation]
share_description: "When your position is sent, what happens with the screen locked or without a network, and the permissions to grant."
---

# Position tracking

The Field App sends your position continuously, including when the screen is locked. Without a
network, positions are kept on the phone and sent when the network comes back.

## Foreground vs background {#premier-plan-vs-arrière-plan}

:::reperes

- **Foreground** The app is open on screen.
- **Background** The app is closed or the screen is locked. Tracking continues.

:::

For background tracking to work, set location to **Always**.

## Permissions to grant {#autorisations-à-accorder}

### Android {#android}

**Location: Allow all the time.**

Leave battery optimization on: tracking works with it. If your position stops being sent while
the app is in the background, **More › Diagnostics** offers **Ignore battery optimization** as a
last resort. The app then uses noticeably more battery.

[Android's location request for Faufil Terrain, before the Allow all the time setting](/img/captures/en/terrain/autoriser-la-position-android.webp)

### iOS {#ios}

**Location: Always.**

[Faufil's Location sharing screen, then the iPhone's location request](/img/captures/en/terrain/autoriser-la-position-iphone.webp)

## The tracking notification (Android) {#la-notification-de-suivi-android}

It shows while the phone is capturing your position. It **disappears during Pause**
(Unavailable status), since no position is captured then. See
[Statuses and pause](/equipe/statuts-et-pause#se-mettre-en-pause).

At rest there is only one notification, in the silent part of the shade: the name of the
operation, your status and the time of the last position sent, for example
"Available · position sent at 2:31 PM".

A second notification is added in these cases:

:::reperes

- **On the way** The name of the destination point, the remaining distance, the time of the last
  position and a progress bar. Green badge.
- **No network** Since what time the phone has had no network. Your positions are sent when the
  network is back. Orange badge.
- **Solo outing** The time of the next check-in. On the way, the destination stays the title and
  the check-in moves to the text.

:::

Tapping it opens the **Map** if there is a destination, otherwise the **Me** tab. An **arrival
alert** (with sound) goes off when you reach the point. See also
**[Notifications](/app-terrain/notifications)**.

## Check the transmission {#vérifier-la-transmission}

The **More** tab shows a badge in the **Position transmission** card.

:::reperes

- **Position transmitting** Green. The server has received a position since the app was
  opened.
- **Waiting to send** Orange. Nothing has been sent yet since the app was opened. This is normal
  right after reopening it: the badge turns green on the first send.
- **Stale position** Orange. The last sends failed.
- **Position not sent** You are on Pause.

:::

Tapping the badge opens the details: **Frequency**, **Last sent**, **GPS accuracy** and
**Battery**, with **Send my position now**. The time of the last send is kept when you reopen
the app, as long as you stay on the same Operation.

[The Position transmission details: Last sent 8 s ago, GPS accuracy 5 m](/img/captures/en/terrain/dernier-envoi.webp)

## Pause tracking {#mettre-le-suivi-en-pause}

See **[Go on Pause](/equipe/statuts-et-pause#se-mettre-en-pause)**.

## Without a network {#hors-réseau}

See **[Offline](/carte/hors-ligne)**: prepare the map before entering a dead zone, and what works
without a network.

## Trial Operation: visible tracking {#opération-dessai}

In a trial Operation, tracking shows on the phone while your role shares its position:

- **iPhone**: iOS's location indicator stays in the status bar.
- **Android**: the Operation's notification shows the tracking. To enter the Operation, allow
  notifications. Otherwise the **Allow notifications** screen opens the phone's settings. If you
  turn them off later, tracking goes on (a Solo Outing or an SOS may depend on it) and the
  **Notifications off** banner offers **Allow**.
- **Report abuse** stays in the **More** tab while you are in the Operation. The link opens an
  email to hello@faufil.org with the Operation's identifier.

An Observer does not share their position: none of this applies to them.

These protections make tracking visible. They do not stop someone holding the unlocked phone
from accepting everything.

### Don't know why Faufil is on your phone? {#faufil-sur-votre-téléphone}

- Leave the Operation: **More** tab, **Leave the Operation**.
- Turn off location: in the phone's settings, deny location to Faufil.
- Uninstall the app.
- Write to hello@faufil.org, or tap **Report abuse** in the **More** tab.

## Without location permission {#sans-autorisation-de-localisation}

If you refuse location, or turn it off in the phone's settings, the app **stays usable**: Map,
Me, Messages and More work normally.

A non-blocking banner reminds you that your position is not sent and offers to open the phone's
settings (**Allow**). Your Asset stays visible to the Team, without its own position, like an
Asset without a phone.

As soon as you grant the permission, the banner disappears. Tracking starts when you return to
the foreground, with no further action.

:::warning My position isn't coming through
See **[Troubleshooting](/app-terrain/depannage)**. It is almost always a matter of
permission.
:::
