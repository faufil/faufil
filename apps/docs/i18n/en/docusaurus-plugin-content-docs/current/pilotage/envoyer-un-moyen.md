---
title: Send an Asset
sidebar_position: 2
app: true
icon: send
description: Give an Asset a destination.
share_description: "Send an Asset to a point or to another Asset, with a route and arrival detection."
gestes: true
hide_table_of_contents: true
---

# Send an Asset

## What it's for {#à-quoi-ça-sert}

[The Control tab: 4x4 Die on the way to Citerne de Sallières, its route drawn on the map](/img/captures/en/coordination/pilotage.webp "Each Asset on the way shows its destination, the distance and the remaining time.")

:::cartes

- **A Dispatch** It sends an Asset to a destination: a POI, or another Asset it has to join.
- **A route** The server calculates it, the crew sees it on their map.
- **Arrival** It is detected 50 m from the destination.

:::

An Asset has only one Dispatch at a time: a new one replaces the previous one. Several Assets can
go to the same POI. To chain several POIs, see [Routing and tours](/pilotage/routage).

## Turn it on {#activer}

Sending an Asset has nothing to turn on. In **Settings › Permissions**, the **Pick their own POI**
switch (on by default) lets the crew send themselves to a POI, without waiting for coordination.

## Coordination side {#côté-coordination}

Sending an Asset is reserved for an Admin or an Editor of the Operation. An Editor can send the
Assets of every Organization in the Operation.

::groupe[Send]

### :icone[send] Send to a POI {#envoyer-vers-un-poi}

Select the Assets, then pick the POI: each one leaves with its own Dispatch.

1. Click one or more Assets, on the map or in **Control**.
2. In the bar at the bottom of the map, click **Send to a POI**.
3. In the window, search for the POI and click it. For a single Asset, the POIs are listed
   nearest first, with their Type and straight-line distance.

[An Asset receives a destination from Faufil Coordination](/videos/app-coordination/envoyer-un-moyen.mp4 "14 seconds, no sound.")

**Example.** 4x4 Die leaves for Citerne de Sallières. Its card in **Control** shows **En route**
and "1.6 km · 2 min".

:::details

The selection bar shows "2 assets selected", **Send to a POI**, then the
[group actions](#agir-sur-plusieurs-moyens). The cross or Esc clears the selection.

Each path creates the same Dispatch:

- **Alt + right-click on a POI**, with Assets selected: the Dispatch goes out at once.
- **Right-click on a POI**, with Assets selected: **Go here**.
- **An Asset's ⋯ menu** in **Control**: **Send to a POI**, as does right-clicking an Asset on
  the map.
- **Right-click on a POI**, or the **⋯** menu of its row in the **Points of interest** tab:
  **Assign an Asset**. Ticking an Asset sends it, unticking it recalls it.

**Send to a POI** opens the window of the same name: search for the POI,
click it, and all the selected Assets leave, each with its own Dispatch.

**Go here** on an empty spot of the map (or Alt + right-click) creates a temporary
"Destination" POI and sends the selected Assets there. It disappears from the lists when no
Dispatch targets it any more; **Keep this point** keeps it. See [POI](/carte/poi).

:::

### :icone[users] Join another Asset {#rejoindre-un-autre-moyen}

The destination can be a moving Asset: the route follows the target.

1. Open the **Send to a POI** window.
2. Under **Join another Asset**, click the Asset to join.

[The Send to a POI window, search "Laval": two POIs, then Binôme Laval and 4x4 Laval under Join another Asset](/img/captures/en/coordination/rejoindre-un-moyen.webp)

**Example.** With "Laval" in the search, 4x4 Laval and Binôme Laval show under **Join another
Asset**.

:::details

The route is recalculated when the target moves more than 250 m away. From an open Alert,
**Dispatch an asset** sends an Asset to the one in Alert, see
[Alerts and responders](/securite/alertes).

On their phone, the crew sees "Join 4x4 Laval" on the map and in **Me**, with the distance and
the age of that Asset's last position. The route follows the target. **Navigate** leads to its
last known position. With no position received, the app shows "Position unknown". Arrival is not
detected: the crew taps **I've arrived**.

:::

::groupe[Follow]

### :icone[eye] Follow the Dispatch {#suivre-la-dépêche}

When it is sent, the Asset switches to **En route**, unless it is Unavailable, Out of service or
in a custom status.

1. In **Control**, read the Asset's destination, distance and remaining time.
2. On a POI, open **Assign an Asset** to see the Assets on their way to it.
3. Read **Seen** or **Not seen yet** for each one.

[The Control tab: 4x4 Die and 4x4 Laval on the way, with their destination and remaining time](/img/captures/en/coordination/pilotage.webp)

**Example.** 4x4 Laval shows "Fumée aperçue, bois … 2.9 km · 9 min".

:::details

A POI's **Assign an Asset** window also shows, for each Asset, a **No route found** or **Route
unavailable** warning, and **Recalculate route**. An Asset that has arrived leaves this list: its
Dispatch is over. **Seen** means the crew has had the destination in front of them.

On the map, the route links the Asset to its destination. Hover over or select the Asset to see
the duration and distance in the middle of the route. In **Control**, the Asset's card gives the
destination, the distance and the remaining time ("1.2 km · 8 min").

#### The route {#litinéraire}

The server calculates the route according to the Asset Type's profile (pedestrian, vehicle, heavy
vehicle). It avoids active Restricted Zones and a circle around each dangerous POI, except the
destination itself. See [Zones](/carte/zones#effet-sur-les-itinéraires).

It is recalculated when:

- the Asset moves more than 75 m away from its line (at most once every 30 seconds);
- the destination is moved, or the target moves more than 250 m away;
- a Restricted Zone or a dangerous POI appears on the way;
- someone clicks **Recalculate route**.

With no route, the coordination map draws a straight dashed blue line, and **Control** gives the
straight-line distance ("~1.2 km"), with no duration. Routes are a suggestion, not a safety
guarantee.

#### Arrival {#arrivée}

The server detects the arrival when the Asset comes within 50 m of its destination, even if the
phone is in a pocket. The crew can also declare it. Arrival ends the Dispatch and sets the Asset
to **Active**, unless it is Unavailable, Out of service or in a custom status. A message shows on
the coordination side: "VL 1 arrived at Poste nord".

#### Journal {#journal}

The Journal keeps the send, the acknowledgement ("VL 1 a vu Poste nord") and the arrival. A
recall, **Cancel the trip** and the arrival write "VL 1 désassigné de Poste nord" there. A
Dispatch replaced by a new one leaves no end entry there.

:::

### :icone[route-off] Recall an Asset {#rappeler-un-moyen}

**Cancel destination** ends the Dispatch, without confirmation.

1. In **Control**, open the Asset's **⋯** menu.
2. Choose **Cancel destination**.

[The ⋯ menu of 4x4 Die, on the way to Citerne de Sallières: Cancel destination is in the list](/img/captures/en/coordination/depeche-en-cours.webp)

**Example.** 4x4 Die no longer goes to Citerne de Sallières and goes back to **Available**.

:::details

The Asset goes back to **Available**, unless it is Unavailable, Out of service or in a custom
status.

:::

### :icone[list] Act on several Assets {#agir-sur-plusieurs-moyens}

The selection bar, at the bottom of the map, acts on all the selected Assets.

1. Select the Assets, on the map or in **Control**.
2. In the bar, choose **Status**, **Cancel destination**, **Frame** or the **⋯** menu.

[The Control tab, with its Assets sorted by Team and the map on the right](/img/captures/en/coordination/pilotage.webp)

**Example.** "Destination cancelled for 2 assets. Binôme A2 and Étienne had none: nothing changed
for them."

:::details

- **Status**: the statuses of an Asset's menu. **Out of service** asks for confirmation when one
  of the Assets has a Tour, because the planned POIs of its Tour become free again.
- **Cancel destination**: ends the Dispatch of each Asset that has one. The number on the button
  counts these Assets. The button is greyed out when none has a destination.
- **Frame**: the map shows all the selected Assets that have a position. With a single Asset, it
  centers on it.
- **⋯ › Move to a Team**: choose a Team, or **No team**.
- **⋯ › New routing with these assets**: opens the
  [New routing](/pilotage/routage#nouveau-routage) window, with only these Assets on the left.

The action runs Asset by Asset, with your rights on each one. An Asset it does not apply to is
skipped, and the others change anyway. A message then says how many Assets changed, which ones
were skipped and why. The selection stays in place, so you can chain another action.

:::

## Field side {#côté-terrain}

### :icone[map-pin-check] Follow your destination {#suivre-sa-destination}

When coordination sends you somewhere, the destination appears at the top of the **Map**, with
the remaining distance and time. Both are read along the route, here as in **Me**.

1. Read the box under the operation's name: "On the way · 1.2 km · 4 min".
2. Tap the point's name to see the route and **I've arrived**.

[The Map: On the way · 4.1 km · 1 h to Citerne de Sallières, the route drawn in blue](/img/captures/en/terrain/destination.webp "© IGN")

**Example.** "On the way · 4.1 km · 1 h", Citerne de Sallières, with **Navigate** on the right.

:::details

**Acknowledging**: coordination sees that you have acknowledged the destination as soon as it
shows on the **Map** or in **Me**, with the app open, or when you tap **Accept** on the "New
destination" notification, without opening the app. Without a network, **Accept** is sent when
the network is back. **Route** opens the **Map** on the route.

On the way, the tracking notification has **I've arrived** and **Route**. **I've arrived**
opens the app, once the phone is unlocked, and records the arrival. If the destination changed
in the meantime, the app says so and records nothing
([Notification buttons](/app-terrain/notifications#boutons-des-notifications)).

The destination also shows in the **Me** tab, which offers **View route**. With no calculated
route, only the distance shows, in a straight line. On the map, the route is drawn. Within 250 m,
a 50 m circle surrounds the destination, until arrival.

With very large text in the phone's settings, the box moves to the bottom of the map, with the
point's address and **Navigate** across the full width.

On arrival, within 50 m or with **I've arrived** in the destination's card, your Asset switches to
**Active**, unless it is Unavailable, Out of service or in a custom status.

[The "Arrival recorded" message for Citerne de Sallières, at the top of the Map](/img/captures/en/terrain/arrivee.webp "© IGN")

:::

### :icone[route] Navigate to the destination {#naviguer-jusquà-la-destination}

Guidance turns the map to your heading and shows the next maneuver.

1. Tap **Navigate**.
2. Follow the maneuver, its distance and the remaining time, then "Destination" at the last one.
3. Tap **Stop** to leave guidance. The destination stays on screen.

[A destination arrives and navigation runs until arrival](/videos/app-terrain/destination-et-navigation.mp4 "29 seconds, no sound.")

**Example.** "438 m, Turn right", towards Citerne de Sallières, 4.1 km away.

:::details

There is no voice guidance.

:::

### :icone[map-pin] Send yourself {#senvoyer-soi-même}

If the Operation allows **Pick their own POI**, the Dispatch goes out without approval from
coordination.

1. Tap a POI on the **Map**.
2. Tap **Go there**.

[The card of Fumée aperçue, bois de Laval, with the Go there button](/img/captures/en/terrain/fiche-poi.webp "© IGN")

**Example.** On the card of "Fumée aperçue, bois de Laval", **Go there** starts the trip.

:::details

During a trip, the app first asks whether you are giving up the current destination: nothing
changes before you answer.

:::

### :icone[route-off] Cancel the trip {#annuler-le-trajet}

**Cancel the trip** ends the Dispatch after confirmation, whether it came from you or from
coordination.

1. Tap the destination's name, at the top of the **Map**.
2. Tap **Cancel the trip**, then confirm.

[The Cancel the trip to Citerne de Sallières confirmation, with Keep going below](/img/captures/en/terrain/annuler-le-trajet.webp "© IGN")

**Example.** "Cancel the trip to Citerne de Sallières? Coordination will see you are no longer
going."

:::details

Coordination sees the Dispatch end. **Keep going** keeps the destination.

:::

## Without a network {#sans-réseau}

- **What you do goes when the network comes back.** The acknowledgement, **I've arrived**, the
  arrival detected at 50 m, **Go there** and **Cancel the trip** are kept on the phone and sent
  when the network comes back.
- **A new Dispatch does not reach a phone without a network.** It shows when the link comes
  back.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **The phone does not ring for a new destination.**
  :pastille[Auto-hébergement]{#on-a-self-hosted-instance-the-phone-does-not-ring-for-a-new-destination}
  It appears when
  the app is open. Elsewhere, the "New dispatch" notification does not say where to go. Back up an
  urgent Dispatch with a [message](/app-terrain/notifications).
- **Arrival next to another Asset is not detected.** The crew reports it with **I've arrived**.
- **A nautical or aerial Asset has no route.** The coordination map draws a straight line.
- **In the field, no fallback straight line.** With no route, only the destination shows.
- **An Actor does not see Go there.** Even when the Operation allows it.
- **Sending an Unavailable or Out of service Asset is possible.** Its status does not change.
