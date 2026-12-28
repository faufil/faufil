---
title: Statuses and Pause
sidebar_position: 3
app: true
icon: circle-pause
description: Available, en route, unavailable.
pastilles: [App Terrain, App Coordination, Part au retour du réseau]
gestes: true
hide_table_of_contents: true
share_description: "The five statuses of an Asset, and how to pause the tracking of your position."
---

# Statuses and Pause

## What it's for {#à-quoi-ça-sert}

The **status** says where an Asset stands. Coordination sees it on the map and in **Control**,
by the status color. There are always five statuses.

:::reperes

- **Available** Free, can receive a mission.
- **En route** Has a destination and is heading there.
- **Active** Arrived, in action.
- **Unavailable** On Pause. The position is off.
- **Out of service** The Asset cannot be used, to be replaced.

:::

Three statuses follow the mission on their own. The mission never touches Unavailable or Out of
service: only an SOS sets an Unavailable Asset back to Available.

The **Pause** is the Unavailable status. During a Pause, the phone stops capturing your position,
and the server neither records nor shares any.

## Turn it on {#activer}

Nothing to turn on. An Organization can rename and recolor its statuses, in the Organization
menu, on the **Asset statuses** page. An Admin or an Editor of the Organization can do this.

A row's pencil opens **Label** and **Color**, and **Reset to default** goes back to the original
name and color. You cannot add or remove a status.

These settings are copied into each new Operation. They do not change an Operation already
created, and cannot be changed from an Operation.

## Coordination side {#côté-coordination}

### :icone[circle-dot] Change an Asset's status {#changer-le-statut-dun-moyen}

To put an Asset on Pause, set it back to Available or report it Out of service.

1. In **Control**, open the Asset's **…** menu.
2. Point to **Status**, then click one of the five statuses.

[An Asset's menu open on Status: Available ticked, then En route, Active, Unavailable and Out of service](/img/captures/en/coordination/changer-de-statut.webp)

**Example.** Patrouille Romeyer goes back to the station: set it **Unavailable**.

:::details

The Asset's **Edit** form has the same field. The change is noted in the Journal, and the crew is
notified. The phone follows as soon as it receives the change.

:::

### :icone[wand-sparkles] Let the mission change the status {#les-changements-automatiques}

En route, Active and Available follow the mission without any action from you.

:::reperes

- **En route** The Asset is sent to a destination.
- **Active** It comes within 50 m of the destination, or the crew taps **I've arrived**.
- **Available** The destination is cancelled before arrival, through **Cancel destination** or
  by the crew.

:::

[4x4 Die En route to Citerne de Sallières, and the Asset's menu with Cancel destination](/img/captures/en/coordination/depeche-en-cours.webp)

**Example.** 4x4 Die is sent to Citerne de Sallières: it goes **En route**, then **Active**
within 50 m.

:::details

Nothing sets an Active Asset back to Available on its own: it is a manual action. The mission
never changes an Unavailable or Out of service Asset. One exception: an SOS sets an Unavailable
Asset back to Available.

:::

### :icone[circle-pause] Recognize a Pause {#reconnaître-une-pause}

An Asset on Pause keeps its last position on the map, in the Unavailable status color.

[In Control, VTT de liaison Unavailable, with the gray edge and Seen 15 s ago](/img/captures/en/coordination/moyen-en-pause.webp)

**Example.** VTT de liaison is **Unavailable**: its row is gray and shows **Seen … ago**.

:::details

Its card in **Control** shows **Seen … ago**, in gray.

Routing **Distribution** leaves out Unavailable and Out of service Assets. Sending one directly
to a POI is not refused, but the Asset stays Unavailable and does not move.

An Out of service Asset stays visible, and its position keeps arriving. Setting it Out of service
frees the stops of its Tour.

:::

## Field side {#côté-terrain}

### :icone[circle-dot] Change status {#changer-de-statut}

The **Your status** drawer lists the five statuses, with their meaning.

1. In the **Me** tab, under your Asset, tap **Change**.
2. Tap the status you want.

[The Your status drawer: Available chosen, En route locked, Active, Unavailable and Out of service offered](/img/captures/en/terrain/changer-de-statut.webp)

**Example.** At Pas de Bret, Gaël Morin taps **Change**, then **Active**.

:::details

What the drawer offers depends on your current status. Statuses that follow the mission and are
not offered are locked, with the note **Changes automatically with the mission**. Unavailable and
Out of service can always be chosen, except the one you are already in.

- **Available**: Active is offered, En route is locked.
- **En route**: Active is offered, Available is locked.
- **Active**: Available is offered, En route is locked.
- **Unavailable** or **Out of service**: only Available is offered, En route and Active are
  locked.

**En route** is never chosen by hand: it comes from being sent to a destination.

**Out of service** asks for confirmation, **Mark out of service?**. To leave it, tap **Set
available again**.

:::

### :icone[circle-pause] Go on Pause {#se-mettre-en-pause}

The phone stops capturing your position, not just sending it.

1. In the **Your status** drawer, tap **Unavailable**. Or, in the **More** tab, tap **Pause
   tracking**.
2. To start again, tap **Resume**.

[In the Field App, the list of Assets, going on pause, then resuming](/videos/app-terrain/equipe-et-statut.mp4 "24 seconds, no sound.")

**Example.** Nina Sabatier takes a lunch break: she taps **Unavailable**, then **Resume** an hour
later.

:::details

As soon as you go on Pause:

- the tracking notification disappears: this is the sign that the Pause has taken effect;
- your battery level is no longer sent, since it goes out with the position;
- the **Asset unavailable** banner stays above the tabs, except on **Me**, where your status
  carries **Resume**.

[The Me tab on Pause: the Unavailable status and the Resume button](/img/captures/en/terrain/pause.webp)

The Pause has no duration. It lasts until you tap **Resume**, or until coordination sets you back
to Available. You then go back to Available, and the position resumes once the server has
confirmed.

During a Pause:

- Messages continue, both ways;
- an **SOS** ends the Pause: your Asset goes back to Available and stays there, see
  [SOS](/securite/sos);
- a **Solo Outing** continues: the Check-in is still due, only the signal loss Alert is
  suspended, see [Go solo](/securite/partir-en-solo);
- **Navigate** to the next POI of your Tour is unavailable. Your Tour is kept and resumes after
  the Pause.

#### Leave the operation {#sortir-de-lopération}

In the **More** tab, **Leave the Operation** stops position tracking and takes you back to the
list of Operations. Your Asset goes to Unavailable. You stay in the Operation and aboard your
Asset: you can come back to it.

:::

## Without a network {#sans-réseau}

- **My status change has not gone out.** It is queued and goes out when the network is back. The
  app shows **"Will be sent when the network is back"**.
- **Does the Pause work without a network?** Yes: it turns the position off right away, even
  without a network.
- **I tapped Resume, but the position does not restart.** It only restarts once the server is
  reached. Without a network, the position stays off until then.
- **I left the operation without a network.** Tracking stops on the phone, but the switch to
  Unavailable may not reach the server.

See also [Offline](/carte/hors-ligne).

## Limits and common problems {#limites-et-problèmes-fréquents}

- **Positions captured during a Pause are never recorded.** Those that arrive later are dropped
  too.
- **The Pause does not make you invisible.** The Asset stays on the map, at its last position.
  There is no setting to hide its position without going on Pause.
- **"Queue full".** The phone keeps 200 pending actions at most. Make the change again when the
  network is back.
