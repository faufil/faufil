---
title: Alerts and responders
sidebar_label: Alerts
sidebar_position: 3
app: true
icon: bell-ring
description: Who is told, in what order, and what to do.
gestes: true
hide_table_of_contents: true
share_description: "What opens an Alert, who is notified and how to take charge of it."
---

# Alerts and responders

## What it's for {#à-quoi-ça-sert}

An Alert signals that an Asset may need help. It first notifies the Operation's Alert
Responders, then every Admin and Editor if no one takes charge of it.

:::reperes[Four causes]

- **SOS** A crew member asks for help. This is distress. See the [SOS](/securite/sos) page.
- **Missed check-in** During a [Solo Outing](/securite/partir-en-solo), no Check-in arrived by
  the deadline, grace period included. This is a doubt, to be checked.
- **Signal lost** During a Solo Outing, no position has arrived for the set time (30 minutes by
  default). This is also a doubt.
- **Low battery** During a Solo Outing, the battery drops below the set threshold (20% by
  default). This is information.

:::

The SOS comes from the phone. The other causes are detected by the server, which checks
deadlines once a minute.

An Alert is opened, then taken in charge, then closed. Each step is written to the Journal.

## Turn it on {#activer}

In **Settings › SOS and solo**:

- an Admin or an Editor picks the **Alert responders**, at the top of the page: one or more
  members of the Operation, Admin, Editor or Member. An Observer cannot be designated;
- an Admin sets **Report a battery below**, 20% by default, in its own card.

Each setting saves on its own. **Saved** shows next to the field once the server has taken it.

A value out of range stays in the field with the reason under it, for example "Between 1 and
1,440 min.", and nothing is sent.

If saving fails, the reason is written in the same place and
the switch goes back to its real value.

The SOS button is on by default. It only appears for a team member assigned to an Asset, see
[SOS](/securite/sos#envoyer-un-sos).

The Missed check-in, Signal lost and Low battery causes only exist if the Solo Outing is turned
on and an Outing is in progress. Their settings are described on the
[Go solo](/securite/partir-en-solo#activer) page.

No-movement detection is not available yet: no "No movement" Alert opens.

### Who is notified {#qui-est-prévenu}

1. When the Alert opens, the Alert Responders are notified by e-mail and by a Field App
   notification, see [Notifications](#notifications).
2. If no one takes charge after **10 minutes**, the Alert escalates: every Admin and Editor of
   the Operation is notified, in addition to the Responders.
3. With no Responder designated, Admins and Editors are notified as soon as the Alert opens.

A Low battery never escalates. The e-mails give the cause and the Operation, never the
position: you read it in the app.

## Coordination side {#côté-coordination}

### :icone[triangle-alert] Read an Alert {#lire-une-alerte}

It shows under the Operation header, above every tab, until it is closed.

:::reperes

- **Solid red** SOS.
- **Light orange background** Missed check-in and Signal lost.
- **Neutral background** Low battery.

:::

[A Missed check-in in the Faufil Coordination banner, and its pill on the Asset's card](/img/captures/en/coordination/check-in-manque.webp)

**Example.** "Missed check-in · Patrouille col des Caux", open for less than a minute, not yet
taken in charge.

:::details

The Alert appears without reloading the page. It shows the cause, the Asset, how long it has
been open, who took charge of it, and the last known position. Click the position to center the
map on it.

In **Control**, the card of an Asset in Alert changes look: see
[the asset card](/equipe/moyens-et-equipes#la-carte-dun-moyen).

:::

### :icone[hand] Handle an Alert {#traiter-une-alerte}

Taking charge stops the escalation, lifting closes the Alert for everyone.

1. Click **Take charge**.
2. If needed, pick an Asset in **Dispatch an asset**: it goes to join the one in alert.
   The nearest comes first.
3. When everything is fine, click **Lift**, then confirm.

[A missed check-in opens an Alert, someone takes charge, then the person answers](/videos/app-coordination/check-in-manque.mp4 "14 seconds, no sound.")

**Example.** Claire Vernet takes charge of the Missed check-in of Patrouille col des Caux. Mila
Jourdan answers, and the Alert closes by itself.

:::details

Lifting closes the Alert for everyone, including on the phone concerned.

**Dispatch an asset** gives each Asset's status and straight-line distance. An Asset that is
Unavailable, Out of service or without a recent position comes last.

In Faufil Coordination, Admins, Editors and Alert responders see Alerts, take charge of them and
lift them. A Responder who is a Member does not dispatch an Asset: only Admins and Editors do.

#### Automatic closing {#fermeture-automatique}

A doubt Alert closes by itself when news arrives:

- a Check-in closes a Missed check-in and a Signal lost;
- a received position closes a Signal lost;
- a battery recharged to more than 5 points above the threshold closes a Low battery;
- ending the Solo Outing closes all its doubt Alerts.

The closed Alert gives the reason: "news received", "battery recharged" or "solo outing ended".

A Missed check-in or Signal lost Alert lifted by hand does not reopen for the same silence. It
reopens only if news arrives and then the silence starts again. A Low battery lifted by hand
does not come back before the end of the Outing.

An SOS never closes by itself. It is lifted by the person who sent it, by an Alert Responder, or
by an Admin or Editor.

:::

### :icone[list] Find every Alert {#retrouver-toutes-les-alertes}

The **Alerts** button in the Operation header lists them, open then closed.

1. Click **Alerts**, top right.
2. Click an open Alert: the map centers on the Asset.
3. For the history, click **View in the Journal**.

[The list of Alerts: a Missed check-in open on Patrouille col des Caux](/img/captures/en/coordination/liste-des-alertes.webp)

**Example.** **Alerts 1**: one Missed check-in open, no closed Alert.

:::details

The button appears with the first Alert. It counts the open Alerts. **View in the Journal**
opens the matching entry.

:::

### :icone[smartphone] On a phone {#sur-un-téléphone}

Below 768 pixels wide, a single Alert shows under the header, on every tab: first the ones not
taken in charge yet, the gravest on top. **+ 2 more** opens the list of Alerts.

- **Take charge** and **Lift** work as on a computer.
- **Show** goes back to **Control** from Messages, Journal, Files or More, and centers the map on
  the Asset.
- Once taken in charge, the Alert fits on one line: the Asset, the cause and who is handling it.

[On a phone, a Missed check-in for Patrouille col des Caux under the Operation header](/img/captures/en/coordination/alerte-sur-telephone.webp)

**Example.** Claire Vernet sees the Missed check-in for Patrouille col des Caux on a phone, and
taps **Take charge**.

The **Alerts** button in the header shows the number of open Alerts and opens the full list,
closed ones included. **Dispatch an asset** sits under each open Alert in that list, and in the
Asset's sheet.

## Field side {#côté-terrain}

### :icone[bell-ring] Handle an Alert from the phone {#traiter-une-alerte-depuis-le-téléphone}

Alert Responders, Admins and Editors have an **Alerts** tab at the bottom of the screen.

1. Tap the **Alerts** tab.
2. On an SOS card, tap **Take charge**, or **Map** for its last position.
3. Tap the card to open its details, then **Lift the alert** when everything is fine, and
   confirm.

[The Alerts tab: an SOS in progress, with Take charge and Map, a Missed check-in being handled, then the Solo outings with the time of their Check-in](/img/captures/en/terrain/onglet-alertes.webp)

**Example.** Olivier Tessier, a Responder, takes charge of the Missed check-in of Patrouille col
des Caux from the phone.

:::details

A badge counts the Alerts in progress. The tab does not depend on an assignment: a Responder
with no Asset sees it too.

The tab lists the Alerts **In progress**, then the **Solo outings**, then the **Recently
closed** Alerts:

- an **SOS** is a red card: the person, their Asset, since when, and the straight-line distance
  from your phone ("1.2 km from you"). Without your position or the Alert's, no distance is
  shown;
- a **Missed check-in** or a **Signal lost** is an amber card, with **Take charge** while it is
  open;
- a **Low battery** is a neutral card, with no button;
- once someone takes charge, "Being handled by" and their name replace the button. An SOS
  being handled stays red.

SOS Alerts come first, then doubt alerts, then information. In each group, open Alerts come
before those being handled, then the newest first. **Recently closed** gives the cause, the
Asset and why it ended.

**Solo outings** lists the Operation's Solo Outings in progress, the nearest deadline first: the
person, their Asset and the time of the next Check-in ("Check-in 6:45 PM"). During an announced
lack of network, "No network until 7:30 PM" replaces the Asset. Once the deadline has passed,
the line says "Check-in due" in amber. Tap a line to see the Asset on the map; without a known
position, the line does not open. With no Solo Outing in progress, the section does not appear.
Admins, Editors and Alert Responders see it; other members do not.

An SOS that arrives while you are reading an Alert's details does not close them: "SOS ·" and
the person's name appear above, with **View**. If you were on another tab, coming back to
**Alerts** shows the list, the SOS first. Any other Alert leaves the screen as it is.

With no Alert in progress, the tab says "No alert in progress" and whether the phone will ring:

- "This phone rings even on silent." when notifications and ringing are allowed;
- otherwise, an amber card "An alert may stay silent", with **Allow ringing** when the phone
  lets you allow it. On iPhone, there is no button yet.

The details of an Alert give its status (nobody has taken charge yet, handled by you or by
someone else, or closed and why), the distance, the time and coordinates of the last position,
with **Map**, and the battery at the last reading when it is known. The buttons stay at the
bottom of the screen: **Lift** and **Take charge**, then **Lift the alert** alone once someone
has taken charge. A closed Alert has no button.

**Take charge** stops the escalation to the others. **Lift the alert** closes it for everyone,
after confirmation.

#### Notifications {#notifications}

The Field App checks for Alerts every 15 seconds, including in the background, on the phone of
an Alert Responder, an Admin or an Editor. A notification shows when an Alert opens, then a
second time when it escalates. It gives the cause and the person, for example "SOS · Marion
Peyre". For an SOS, it also gives the Asset and how far it is from you, as the crow flies. It never
gives coordinates. Tapping the notification opens the **Alerts** tab.

An Alert has only one notification. The escalation, the taking charge and the end replace it
instead of adding to it. The escalation rings. The taking charge and the end show without sound:
"SOS taken in charge", "SOS over", or for another cause "Alert taken in charge" with the cause.
When you take charge of or lift the Alert from your phone, its ringing stops and you get no
notification of your own action.

An SOS rings a second time 2 minutes after it opens if no one has taken charge. The phone
schedules this itself: it rings with the app closed and without network too, and is cancelled as
soon as the phone learns of the taking charge or the end. Two limits:

- A phone without network can ring for an SOS someone already took charge of.
- On iPhone, the second ring only exists while the app runs. With the app closed, the SOS rings
  once.

The escalation at 10 minutes, decided by the server, does not change.

Except on a self-hosted instance, the server also sends the notification: on Android through
Firebase Cloud Messaging, Google's service, and on iPhone through Apple's. It arrives even when
the app is closed, and shows only once if the app already showed it. On Android, the phone needs
Google services. Google and Apple only receive the type of event, never the name or the position:
the phone then asks the Faufil server for the person and the distance, with your session
([Notifications sent by the server](/app-terrain/notifications#notifications-envoyées-par-le-serveur)).

- **SOS**: on Android, a 30-second alarm on the alarm volume, even in silent mode. It stops
  sooner if you dismiss the notification.
- **Missed check-in, Signal lost**: three strokes, on the same volume, even in silent mode.
- **In "Do Not Disturb"**: these two ring if you granted access in the **Urgent notifications**
  setting of the **More** tab.
- **Low battery**: a notification without sound, in the Information channel.
- **On iPhone**: SOS, Missed check-in and Signal lost get through Focus, with their sound, but
  stay silent in silent mode. Low battery shows without a sound.

The notification of an open Alert has two buttons, except for a low battery
([Notification buttons](/app-terrain/notifications#boutons-des-notifications)):

- **Take charge** opens the app, once the phone is unlocked, takes the Alert in charge and shows
  its card.
- **Map** opens the **Map** on the Alert's Asset.
- Without a network, the app says "Can't do that right now. Try again when the network is
  back." and the SOS notification stays.
- If someone else took it in charge in the meantime, or if it is closed, the app says so.

Nothing shows for an Alert already taken in charge, for the one you raised yourself, nor when the
**Alerts** tab is open. See
[What makes the phone ring](/app-terrain/notifications#ce-qui-fait-sonner-le-téléphone).

:::

## Without a network {#sans-réseau}

- **"Can’t do that right now. Try again when the network is back."** Taking charge of and
  lifting an Alert need a network. Nothing is lost.
- **"No news from the server".** The Alerts tab stops refreshing. It keeps the Alerts it
  already knows and gives the time of the last update.
- **The person on a Solo Outing has no network.** Missed check-in and Signal lost Alerts are
  opened by the server, without waiting for anything from their phone.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **No Responder is notified.** Check that at least one Alert Responder is designated.
  Otherwise, Admins and Editors receive every Alert.
- **Nothing rings when the app is closed.**
  :pastille[Auto-hébergement]{#on-a-self-hosted-instance-nothing-rings-when-the-app-is-closed}
  If the system has stopped the app, the Alert only appears when it reopens. The same goes for an Android phone
  without Google services. The e-mail is the fallback.
- **A Responder who does not share their position is more exposed.** The system stops the app
  more often: without a notification from the server, the Alert may only appear when it reopens.
- **No Low battery or Signal lost Alert outside a Solo Outing.** These causes are only watched
  during an Outing.
- **No "No movement" Alert yet.** A phone that stops moving opens no Alert: only the Check-ins and
  Signal lost warn coordination.
- **Signal lost is suspended during a Pause.** It is also suspended during an announced lack of
  network.
- **A notification is not guaranteed.** The Journal and Faufil Coordination remain the
  reference.
- **Faufil does not contact emergency services.** The Alert notifies the people designated in
  the Operation.
