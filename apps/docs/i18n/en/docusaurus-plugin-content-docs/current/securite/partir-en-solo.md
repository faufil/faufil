---
title: Go solo
sidebar_position: 2
app: true
icon: footprints
description: The phone checks on you at regular intervals.
gestes: true
hide_table_of_contents: true
share_description: "Go out alone and confirm regularly that you are fine. An Alert opens if a confirmation is missed."
---

# Go solo

## What it's for {#à-quoi-ça-sert}

The Solo Outing protects a person who goes out alone, even in a dead zone. They confirm at
regular intervals that all is well: this is the Check-in.

If no Check-in arrives by the deadline, the server opens an Alert, which the Alert Responders
receive.

:::danger
In a dead zone, the Alert goes out at the Check-in deadline, not at the moment of the accident.
:::

The server opens the Alert when the Check-in is missed, without waiting for anything from the
phone. Choose a Check-in interval that suits the risk.

The Solo Outing adds to your usual emergency procedure. To ask for help right away, use the
[SOS](/securite/sos).

## Turn it on {#activer}

In **Settings › SOS and solo**, an Admin turns on **Solo outing**. It is off by
default.

Once it is on, the three steps of a missed Check-in show with the delays set: Check-in
requested, Reminder during the grace period, then Alert. Below them, three settings appear:

:::reperes

- **Check-in every** The time between two Check-ins, 60 minutes by default.
- **Grace period** The time allowed after the deadline before the Alert, 5 minutes by default.
- **Alert with no position for** How long without a received position before an Alert, 30 minutes by default.

:::

Each change to these settings is written to the Journal.

These values are copied onto each Outing when it starts. Changing them later does not change an
Outing already in progress.

Until the Operation is "Open", the **Go solo** button does not appear in the Field App.

## Coordination side {#côté-coordination}

### :icone[play] Start an Outing for an Asset {#démarrer-une-sortie-pour-un-moyen}

For a person who leaves without starting the Outing themselves.

1. In **Control**, open the Asset's **…** menu.
2. Choose **Start a solo outing**.
3. Enter the planned duration in minutes, then confirm.

[A solo outing is started for an Asset from its menu](/videos/app-coordination/sortie-en-solo.mp4 "12 seconds, no sound.")

**Example.** Mila Jourdan sets off alone toward the Col des Caux. Claire Vernet starts a
120-minute Outing for Patrouille col des Caux.

:::details

This action is reserved for Admins and Editors. The Asset must have a crew member assigned: they
are the one who answers the Check-ins.

**End the solo outing**, in the same menu, ends it. The crew member's phone follows within a few
seconds. Closing the Operation also ends the ongoing Outings: the closing window names them first.

The start, each Check-in, an announced lack of network, an extension and the end of the Outing
are written to the Journal.

:::

### :icone[timer] Follow the Check-in {#suivre-le-check-in}

In **Control**, a marker on the Asset's card gives the time left before the next Check-in.

:::reperes

- **"12 min"** The time left before the Check-in.
- **"3 min late", in amber** The grace period is running.
- **Red pill** A "Missed check-in" or "Signal lost" Alert is open.

:::

[Patrouille col des Caux on a missed check-in: a red pill on its card, the Alert banner at the top](/img/captures/en/coordination/check-in-manque.webp)

**Example.** Patrouille col des Caux shows "3 min late": coordination looks at its last
position.

:::details

During an announced lack of network, the marker gives the time that period ends. The tooltip
gives the exact Check-in time, the grace period, the interval and the planned end.

When a "Missed check-in" or "Signal lost" Alert opens, the red pill takes the place of the
marker. Handling the Alert is described on the [Alerts and responders](/securite/alertes) page.

Alert Responders also see the Solo Outings in progress, with the time of the next Check-in, in
the Field App's **Alerts** tab, even with no Asset.

:::

## Field side {#côté-terrain}

### :icone[footprints] Set off {#partir}

Before going alone, while you still have a network.

1. Tap **Go solo**, on the map.
2. Choose the **Planned duration**, the interval (**Check-in every**) and the **Grace delay**.
3. Tap **Go**. The button shows the planned end time.

[Setting up a 4-hour solo outing, then leaving](/videos/app-terrain/partir-en-solo.mp4 "15 seconds, no sound.")

**Example.** Mila Jourdan leaves for 4 hours toward the Col des Caux, with a Check-in every 60
minutes.

:::details

The interval and the delay are prefilled with the Operation's settings.

[The Go solo sheet in the Field App](/img/captures/en/terrain/partir-en-solo.webp "© IGN")

You need a network to set off. Without one, the screen shows "Can’t start the outing right
now": try again before leaving the covered area. If the server refuses the start, the screen
shows "Can’t start the outing.", or "No Asset assigned." when you have no Asset.

The **Go solo** button only appears if an Asset is assigned to you. An Outing already in
progress continues if your Asset is taken away from you.

During the Outing, a card above the tabs shows the time of the next Check-in. It carries the
**All good** button and a **⋯** menu.

[The Map during a Solo outing: the next Check-in time, All good and ⋯](/img/captures/en/terrain/sortie-en-solo.webp "© IGN")

#### During a Pause {#pendant-une-pause}

Check-ins continue during a Pause: a forgotten Pause does not cut the protection. Signal loss,
however, is suspended, since the Pause stops sending positions.

#### Battery {#batterie}

During a Solo Outing, the phone sends its position at least once a minute, even when you are not
moving, so that coordination does not get a false "Signal lost" Alert. The Outing therefore uses
more battery: set off with a charged phone. When the Outing ends, tracking goes back to its usual
pace.

:::

### :icone[circle-check] Answer the Check-in {#répondre-au-check-in}

At each deadline, the phone asks **"All good?"**, even without a network and with the app
closed.

1. Tap **All good**, on the notification or on the orange **"Check-in requested"** card.

[The check-in request arrives and the person answers](/videos/app-terrain/check-in.mp4 "15 seconds, no sound.")

**Example.** At 14:46, Mila Jourdan taps **All good** on the orange card.

:::details

At the planned end, the question becomes **"Outing over?"**. Tap **End** to finish the Outing, or
**Continue** to keep it going: **Continue** counts as a Check-in. The planned end is a deadline
like the others: with no answer, an Alert opens too.

[A Check-in requested on the Field App map](/img/captures/en/terrain/check-in.webp "© IGN")

#### Phone permissions {#autorisations-du-téléphone}

For the reminders and the alarm to ring, allow notifications.

On Android, also allow **Alarms & reminders**. Without this permission, the app shows
**"Reminders not guaranteed"** with an **Allow alarms** button. The card shows **"Reminders not
scheduled"** if the phone refused to schedule them.

#### When the phone stops moving {#immobilité}

**No-movement detection is not available yet.** The phone does not ask this question and no
"No movement" Alert opens: only the Check-ins and Signal lost protect you.

Once it is, the phone will ask "All good?" if it does not move at all for the delay the Operation
set. Answering **All good** will count as a Check-in. With no answer after the grace period, the
server will open a "No movement" Alert, which only a Check-in will close.

:::

### :icone[alarm-clock] Stop the alarm {#sans-réponse--lalarme}

With no answer by the end of the grace period, a **"Check-in missed"** alarm rings and vibrates,
even with the screen locked.

1. Tap **All good**: the alarm stops and coordination is notified.

[The urgent Missed check-in notification, on an iPhone home screen](/img/captures/en/terrain/alarme-de-check-in.webp)

**Example.** Mila Jourdan missed the 14:46 Check-in. At 14:51 the alarm rings and Mila taps
**All good**.

:::details

The alarm is scheduled five times, one minute apart, then the phone does not set it off again.

At the same moment, the server opens the "Missed check-in" Alert on its side. The app's card
shows **"Check-in overdue since…"**.

:::

### :icone[wifi-off] Announce a zone without network {#annoncer-une-zone-sans-réseau}

Before entering a zone without network, to push back the Check-in deadline.

1. Tap the **⋯** menu on the Outing card.
2. Tap **Going out of coverage**.
3. Choose a duration: 30 minutes, 1 h, 2 h or 4 h, then **Go**.

[A 2-hour stretch without network is announced](/videos/app-terrain/sans-reseau.mp4 "14 seconds, no sound.")

**Example.** Before the Vallon sans réseau, Mila Jourdan announces 2 hours without network.

:::details

The absence counts from now: the Check-in deadline and signal monitoring don't fall before it
ends. This announcement needs a network: make it before you go. If the chosen duration runs past
the Outing's planned end, the sheet says so before **Go**.

[The Going out of coverage sheet: four durations, 2 h chosen](/img/captures/en/terrain/annoncer-hors-reseau.webp "© IGN")

The next Check-in ends the announced absence. You can announce another one afterwards.

:::

### :icone[plus] Extend {#prolonger}

When you need more time than planned.

1. Tap the **⋯** menu on the Outing card.
2. Tap **Extend**.
3. Choose a duration: 30 minutes, 1 h, 2 h or 4 h, then tap **Extend**. The button shows the new
   end time.

[The Extend the outing sheet: four durations, 1 h chosen, and the new end time](/img/captures/en/terrain/prolonger-la-sortie.webp "© IGN")

**Example.** At the Col des Caux at 15:30, Mila Jourdan still has an hour of walking. She extends
her Outing by 1 h: the planned end moves from 16:00 to 17:00.

:::details

The duration is added to the planned end. Extending does not count as a Check-in: the next
Check-in never falls later than a normal Check-in. Coordination sees the new end in
**Control** and the extension in the Journal.

An Admin or an Editor can also extend an Outing. An ended Outing can't be extended.

:::

### :icone[flag] End {#terminer}

When you are back, to stop the Check-ins.

1. Tap the **⋯** menu on the Outing card.
2. Tap **End outing**.
3. Tap **End** to confirm, or **Continue** to keep the Outing.

[The Solo Outing menu: Extend, Going out of coverage and End outing](/img/captures/en/terrain/terminer-la-sortie.webp "© IGN")

**Example.** Back at the Abri de Valcroissant, Mila Jourdan ends the Outing.

:::details

The phone's reminders are cancelled and the Outing's doubt Alerts are closed.

When the Operation is closed, the Outing ends with it: the phone shows "Outing ended: the
Operation is closed".

:::

## Without a network {#sans-réseau}

- **Does the phone still ask without a network?** Yes: it asks the questions and rings the
  alarm without a network. The server keeps the deadline: it waits for nothing from the phone
  to open the Alert.
- **The card shows "Check-in waiting for network".** Your answer is kept. It goes out when the
  network is back, with the time of the answer. If it arrives after the deadline, it closes the
  "Missed check-in" Alert.
- **The card shows "End of outing waiting for network".** You tapped **End outing** without a
  network. Until then, coordination considers the Outing in progress and may receive an Alert
  at the deadline.
- **The card shows "Extension to… waiting for network".** You extended without a network. The
  extension goes out when the network is back. Until then, the reminders and coordination keep
  the old planned end.
- **The card shows "Extension refused".** The Outing was ended, or its end changed in the
  meantime. Open the **⋯** menu to see the planned end, then extend again if needed.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **The Go solo button does not appear.** The Solo Outing is turned off for the Operation, the
  Operation is not "Open", an Outing is already in progress, or no Asset is assigned to you.
- **The alert arrives late.** In a dead zone, coordination learns nothing before the Check-in
  deadline and the end of the grace period. With a Check-in every 60 minutes, an accident can
  stay unknown for more than an hour.
- **On iPhone, the alarm is short or silent.** Each ring lasts 30 seconds at most. It does not
  ring in silent mode: Faufil does not yet have Apple's permission for critical alerts.
- **On Android, reminders arrive late.** The "Alarms & reminders" permission may be missing.
  Grant it from the **Allow alarms** button.
- **Low battery is only watched during a Solo Outing.** Outside an Outing, it opens no Alert.
- **A phone that stops moving warns no one.** No-movement detection is not available yet. See
  [When the phone stops moving](#immobilité).
- **Faufil does not contact emergency services.** The Alert notifies the people designated in
  the Operation.
