---
title: SOS
sidebar_position: 1
app: true
icon: life-buoy
description: Tell coordination you need help.
motsCles: [lost, injured, emergency, help]
share_title: "Send an SOS"
share_description: "Tell coordination that someone needs help. The SOS does not replace calling emergency services."
pastilles: [App Terrain, App Coordination, Part au retour du réseau]
gestes: true
hide_table_of_contents: true
---

# SOS

:::danger
Faufil does not contact emergency services. In immediate danger, call them first.
:::

## What it's for {#à-quoi-ça-sert}

The SOS tells coordination that a person needs help, in a single gesture. It opens a
highest-level Alert, which the Alert Responders receive right away.

It notifies the people designated in the Operation and adds to your usual procedure, without
replacing it.

## Turn it on {#activer}

In **Settings › SOS and solo**, an Admin sets the SOS button. It is on by default,
with or without the Solo Outing.

Until the Operation is "Open", the button does not appear in the Field App, and the settings
card says so.

## Coordination side {#côté-coordination}

### :icone[siren] Handle an SOS {#traiter-un-sos}

It shows in solid red under the Operation header, above every tab.

1. Click **Take charge**: the escalation stops.
2. If needed, pick an Asset in **Dispatch an asset**: it goes to join the one in alert.
3. When everything is fine, click **Lift**, then confirm.

[An SOS reaches coordination, someone takes charge of it, then it is lifted](/videos/app-coordination/sos.mp4 "An SOS comes in, someone takes charge, then it is lifted. 19 seconds, no sound.")

**Example.** Patrouille Archiane sends an SOS below the Glandasse. Claire Vernet takes charge
and dispatches 4x4 Die.

:::details

The banner appears without reloading the page. It shows the Asset, how long it has been open,
who took charge of it and the last known position. Click the position to center the map.

These actions are reserved for Admins and Editors. Each step is written to the Journal. When the
SOS is lifted, the banner disappears. The person who sent the SOS gets **"SOS lifted"** on their
phone, unless they lifted it themselves.

An SOS never closes by itself. It is lifted by the person who sent it, by an Alert Responder or
by an Admin or Editor.

An SOS ends the Pause of the Asset concerned: its position tracking resumes right away and
continues after the SOS is lifted. To put the Asset back on Pause, you have to do it again.

:::

### :icone[bell-ring] Know who is notified {#qui-est-prévenu}

The Alert Responders first, then every Admin and Editor if no one handles it.

:::reperes

- **When it opens** The Alert Responders, by e-mail and by a Field App notification. Every
  Admin and Editor sees the banner.
- **After 10 minutes** If no one takes charge, every Admin and Editor of the Operation.
- **With no Responder designated** Every Admin and Editor, as soon as it opens.

:::

[The SOS and solo settings: Alert Responders, SOS button, Solo Outing and battery threshold](/img/captures/en/coordination/sos-et-solo.webp)

**Example.** Olivier Tessier is an Alert Responder, so Olivier is notified first.

:::details

Responders are designated in **Settings › SOS and solo**, see
[Alerts and responders](/securite/alertes#activer).

The e-mail does not contain the position: you read it in the app. The Field App notification
gives the person's name and how far they are from you, never the position. See [What makes the phone ring](/app-terrain/notifications#ce-qui-fait-sonner-le-téléphone).

:::

## Field side {#côté-terrain}

### :icone[life-buoy] Send an SOS {#envoyer-un-sos}

The red **SOS** button sits on the map, top right.

1. **Press and hold the SOS button for 3 seconds.**\
   The screen darkens and a ring fills around a countdown.
2. **The phone vibrates.**\
   The SOS goes out and a red screen confirms it.
3. **The SOS panel stays on screen.**\
   It is red, **"SOS not received yet"**, until coordination has it. It turns green, **"SOS
   received at 15:04"**, when the server has confirmed it, then **"SOS acknowledged"**.

   It shows one line per way to send. It is on every tab, above the status banner, and stays on
   screen if the app is closed and opened again.

[SOS held for 3 seconds, confirmation screen, then the SOS is lifted](/videos/app-terrain/sos.mp4 "18 seconds, no sound.")

**Example.** Gaël Morin twists an ankle at the Pas de la Roche and holds **SOS** until it
vibrates.

:::details

The button never moves, whatever the map shows: destination, navigation, banner or Solo
Outing.

If you let go before 3 seconds, nothing is sent and the screen shows **"SOS not sent"**.

The button only appears if an Asset is assigned to you: an SOS is sent from an Asset. It
disappears when the server answers that you have none. Until the app has that answer, at
startup or without a network, the button stays on screen. An SOS already sent stays on screen
and can be lifted, even if your Asset is taken away from you.

:::

### :icone[circle-check] Cancel your SOS {#lever-son-sos}

When everything is fine, the SOS panel lets you lift it.

1. On the SOS panel, tap **Lift the SOS**.
2. Confirm.

[The green SOS received panel, with Lift the SOS, above the Solo Outing](/img/captures/en/terrain/sos-bandeau.webp "© IGN")

**Example.** Gaël Morin reaches the Abri de Valcroissant on foot and cancels the SOS.

:::details

The panel changes to **"SOS acknowledged"** when someone handles it, with their name: "Claire
Vernet is on it".

On the map, the button shows **Received** (**Pending** while it is sent, **Not sent** without a
network): tap it to see the SOS status again. If coordination lifts the SOS on their side, the
panel gives way to
**"SOS lifted"**: "Coordination lifted your SOS." Tap **Dismiss** to remove it. With the app
closed, a **"SOS lifted"** notification tells you.

:::

## Without a network {#sans-réseau}

- **Does the SOS go out without a network?** It is queued and goes out as soon as the network
  is back. No notification goes out before: in a dead zone, coordination does not know.
- **Does the SOS go out by SMS?** No, even if a number is set in the Operation. Without internet,
  also raise the alarm another way: a call, a radio or an SMS you write yourself.
- **Other items were already waiting.** The SOS goes out before them: points, messages and
  status changes.
- **The panel says "SOS not sent".** No way to send can carry it: no one is notified. It
  changes to **"SOS not received yet"** once the network is back, then to **"SOS received
  at …"** only when coordination has received it.
- **Lifting the SOS needs a network.** Without one, the app shows "Could not lift the SOS
  right now. Try again when the network is back." The SOS stays open.
- **I am going alone into a dead zone.** The [Solo Outing](/securite/partir-en-solo) notifies
  coordination at the Check-in deadline, without the phone having to send anything.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **The button does not appear.** The SOS is turned off for the Operation, the Operation is not
  "Open", or no Asset is assigned to you. The button comes back as soon as an Asset is assigned
  to you.
- **The screen shows "SOS not sent".** The button was released before 3 seconds. Try again and
  hold until it vibrates.
- **The panel stays red.** The server has not confirmed the SOS yet: coordination has received
  nothing. **Sending over Wi-Fi** or **Sending over mobile data** says it is on its way, with the
  attempt number: **"Sending over Wi-Fi, attempt 3"**.
- **My Asset was on Pause.** The SOS ends the Pause. Position tracking resumes right away, even
  without a network, and continues after the SOS is lifted.
- **I had asked for a Pause without a network, before the SOS.** It is not sent after the SOS.
- **The SOS stays open.** An SOS never closes by itself. It is lifted by the person who sent it,
  by an Alert Responder or by an Admin or Editor.
