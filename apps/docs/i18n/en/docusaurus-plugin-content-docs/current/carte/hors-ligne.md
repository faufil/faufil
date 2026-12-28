---
title: Offline
sidebar_position: 4
app: true
icon: wifi-off
description: Download the map before you leave.
pastilles: [App Terrain, Marche sans réseau]
gestes: true
hide_table_of_contents: true
share_title: "Offline map"
share_description: "Download the map before you leave, and know what keeps working without a network."
---

# Offline

## What it's for {#à-quoi-ça-sert}

:::cartes

- **The offline map** The basemap of the area covered by the Operation, kept on the phone.
  Without it, the Field App map stays grey without a network.
- **Queued actions** Positions are kept and then sent, and most actions wait for the network
  to come back.
- **Refused actions** A few actions need the server. The list is further down, in
  [Without a network](#sans-réseau).

:::

## Turn it on {#activer}

With no covered area, nothing can be downloaded. An Admin declares it in **Settings › Area and
routes**, **Perimeter** section: see [Declare the covered area](#déclarer-la-zone-couverte).

The Perimeter is also used to compute routes. It can no longer be changed once the Operation
is closed.

## Coordination side {#côté-coordination}

### :icone[square-dashed] Declare the covered area {#déclarer-la-zone-couverte}

The Perimeter is the rectangle that phones download.

1. Open **Settings › Area and routes**.
2. Drag a rectangle on the map, or tap **Suggest a frame**.
3. Adjust it: drag the frame to move it, or one of its four handles to resize it. Its size in
   km shows in a corner.
4. Tap **Save**. **Cancel** goes back to the saved frame.

[The Perimeter on the Area and routes map: a green 14 × 11 km frame around Die, with its four handles](/img/captures/en/coordination/perimetre.webp)

**Example.** For "Veille du massif, Glandasse", a rectangle from Die to Aix-en-Diois.

:::details

**Suggest a frame** draws a rectangle around the Assets and POIs already placed, or in the middle
of the map if there are none. It is never saved without you.

**Coordinates** opens the West, South, East and North bounds, in degrees, to set the frame with
the keyboard. A misplaced bound shows the reason under the fields, for example a West bound east
of the East bound. The coordinates stay usable when the basemap doesn't load.

Nothing applies before **Save**. Leaving the page with a changed frame asks for confirmation.
**Remove** asks for confirmation too.

The Perimeter only moves if an Admin changes it. An Editor sees the frame but can't change it. Changing the Perimeter, or removing it with
**Remove**, doesn't touch maps already downloaded, but the Field App shows **Perimeter
changed**.

After a change, tell the field so they update them before leaving. After a removal, there is
nothing left to update: the map already downloaded stays readable without a network until
someone deletes it.

:::

### :icone[wifi-off] Follow a phone without a network {#suivre-un-téléphone-sans-réseau}

Its position stops updating on the map, and **Seen … ago** grows older on the Asset's card.

[The list of Assets: VTT de liaison seen 1 hour ago, in red](/img/captures/en/coordination/dernier-contact.webp)

**Example.** VTT de liaison has sent nothing for 1 hour: its **Seen 1 h ago** turns red.

:::details

The Asset shows **"Position received … ago"**. See also
[Track last contact](/equipe/moyens-et-equipes#suivre-le-dernier-contact).

When the network is back, the kept positions arrive with their capture time, and the queued
actions arrive in the order they were done.

A message sent at least 2 minutes after it was written keeps the time it was written. In
Faufil Coordination, it arrives at the bottom of the thread with **"Written at 14:02"**. Hover
over the time to see when it was written and when it was received.

The Journal places the message at the time it was written. Journal exports give that time, and
the CSV adds the time received in the **Received at** column.

:::

## Field side {#côté-terrain}

### :icone[download] Download the map {#préparer-le-téléphone-avant-une-zone-blanche}

Before a dead zone, with a network, preferably on Wi-Fi.

1. On the map, tap **Map display**.
2. Choose **Streets**, **Minimal**, **Dark** or **IGN Plan**.
3. At the bottom of the sheet, on **Offline map**, tap **View the area**. The map shows the
   covered area in a green frame and darkens the rest.
4. Tap **Download**.
5. Wait until it finishes: the percentage goes up to 100%, with the size already downloaded.

[Downloading the map of the area for offline use](/videos/app-terrain/carte-hors-ligne.mp4 "23 seconds, no sound.")

**Example.** At the association's premises, on Wi-Fi, the Operation's map downloads before
leaving.

:::details

[The Map display sheet: the eight basemaps, then Offline map and View the area](/img/captures/en/terrain/affichage-de-la-carte.webp)

The other basemaps can't be taken offline: with one of them, the offline map shows **"Choose
Streets, Minimal, Dark or IGN Plan."**

The **Offline map** sheet gives the basemap and the size of the area in km. With a known
position, it also says whether you are inside the covered area, or how many km away. The map
can still be moved. Closing the sheet brings back the view you had, and a download in progress
goes on. The back arrow returns to **Map display**.

Once ready, the area is tagged **Downloaded**, and the sheet gives its size in MB and its date.
That basemap's thumbnail carries a download arrow. The offline map keeps its basemap if you
choose another one afterwards: without a network, the map switches back to that basemap.

For a large area, the sheet shows **Large download**, and the button becomes **Download
anyway**.

Without a Perimeter in the Operation, the offline map shows **"No perimeter declared"**. The
phone keeps a single offline map per Operation.

#### Update after a Perimeter change {#mettre-à-jour-après-un-changement-de-périmètre}

When the coordination has enlarged the covered area, the offline map shows **Part of it is
missing**. If it only made it smaller, it shows **Perimeter changed**. Tap **View the area**:
the green frame shows what the phone already has, and the missing part is hatched. Tap
**Update**: the map is downloaded again, with the same basemap.

If the coordination removed the Perimeter, or enlarged it past the IGN Plan limit, there is
nothing to update. The sheet only offers **Delete**.

If the network drops during the download, the offline map shows **Stopped at 45%**, for
example. Tap **View the area**, then **Retry**: the download resumes where it stopped.

#### Delete the offline map {#supprimer-la-carte-hors-ligne}

On **Offline map**, tap **View the area**, then **Delete**. When asked **"Delete the offline
map?"**, tap **Delete**, or **Keep** to go back.

:::

### :icone[mountain] Take the IGN Plan offline {#plan-ign-pour-la-forêt-et-la-montagne}

For forests and mountains: contour lines, trails and place names.

1. In **Map display**, choose **IGN Plan**.
2. On **Offline map**, tap **View the area**, then **Download**.

[IGN Plan chosen in Map display, the offline map at 98%](/img/captures/en/terrain/plan-ign-hors-ligne.webp "© IGN")

**Example.** The IGN Plan of the massif downloads: 98%, 22 MB already on the phone.

:::details

Offline, **IGN Plan** stays readable at the closest zoom, with the IGN credit and the date of
the plan. It is only detailed in France, overseas territories included.

The IGN provides it for free but limits large downloads. Beyond about 20,000 tiles, an area of
roughly 200 km by 200 km, the offline map shows **"Too large for IGN Plan"** and downloads
nothing. Ask the coordination for a tighter Perimeter, or tap **View the area**, then **Choose
another basemap** to take Streets, Minimal or Dark.

:::

### :icone[unplug] Recognize the loss of network {#reconnaître-la-perte-de-réseau}

When the server stops answering, a **"Link lost"** banner shows for how long.

1. Tap the banner to retry.

[The Link lost banner, for 1 min, above the Solo outing](/img/captures/en/terrain/liaison-perdue.webp "© IGN")

**Example.** **Link lost, for 1 min**: the downloaded map stays readable.

### :icone[wifi-off] Carry on without a network {#continuer-sans-réseau}

The downloaded map is shown, and most actions wait for the network to come back.

[The map on IGN Plan during an announced time without a network, with the Vallon sans réseau Zone](/img/captures/en/terrain/hors-reseau.webp "© IGN")

**Example.** In the Vallon sans réseau, a status change leaves when the network is back.

:::details

#### What works {#ce-qui-marche}

- **The downloaded map** is shown, with the POIs and Zones already loaded. This data stays
  available even if you restart the application, which then shows its age:
  **"Cached data: … old"**.
- **Your Tour** stays on screen if you restart the application: the route, the numbers, the
  totals and the list. The phone only keeps your own Asset's Tour, for 7 days at most, and
  erases it when you sign out or change Asset or Operation. When the network is back, the
  server's Tour replaces it.
- **Moving to the next point of your Tour**: **Navigate** guides you to the next point with
  the route and the instructions computed before the network dropped. Toward a point with no
  path, the map draws a straight line. If you leave the route, the application shows how far
  you are from it and hides the time: the route is computed again when the network is back.
- **Resume the Operation**: if the list of Operations is unavailable, the application
  offers to resume the last one with **Resume**.
- **Your positions** are kept on the phone and then sent when the network is back, with
  nothing for you to do.
- **The SOS** is queued. See [SOS](/securite/sos).
- **Check-ins and the end of a Solo outing** are queued. See
  [Going out solo](/securite/partir-en-solo).

These actions are queued and leave when the network is back, in the order you did them:

- change status, go on Pause and come back from it;
- send a message;
- create a POI;
- **Go there**, **I've arrived** and **Cancel the trip**;
- **Navigate** to the next point of your Tour.

The application shows **"Will be sent when the network is back"**.

If, during the outage, the coordination removed the point you were heading to from your Tour
or replaced your trip, the move is dropped when the network is back. The application then shows
the server's Tour and, once, **"Tour updated"**.

#### What is refused {#ce-qui-est-refusé}

These actions need the server. Without a network, the application refuses them with a
message, and nothing is changed:

- **Change Asset**;
- edit or delete a POI;
- edit your Tour: add or remove a point, reorder it;
- start a Solo outing, and announce **Going out of coverage**;
- sign in, join an Operation, answer an invitation;
- **Report a problem**, in the **More** tab;
- delete your account.

#### What is not guaranteed {#ce-qui-nest-pas-garanti}

**Lift the SOS**, **Take charge** and **Lift the alert** are not queued. Without a network,
the action stays pending while the application is open, then leaves when the network is back.

If the server doesn't answer, it fails and the application shows **"Could not lift the SOS
right now"** or **"Can’t do that right now"**. When the network is back, check the state of
the alert and do the action again if needed.

:::

## Without a network {#sans-réseau}

- **When do queued actions leave?** When the network is back, in the order you did them. The
  list is in [What works](#ce-qui-marche).
- **Some actions are refused without a network.** The app shows a message. See
  [What is refused](#ce-qui-est-refusé).
- **Lift the SOS, Take charge and Lift the alert are not queued.** See
  [What is not guaranteed](#ce-qui-nest-pas-garanti).
- **Where does the downloaded map end?** A green line marks its edge, with **End of the
  offline map** next to it, and the outside is darkened. Assets and POIs stay visible beyond
  it. While navigating, only the line shows.
- **Go back to the area.** When the map no longer shows any of the area, the app shows
  **Outside the downloaded map** and a **View the area** button with the distance. Tap it.
- **Downloading the offline map needs a network.** If it fails, the area's sheet shows
  **Download interrupted** and a **Retry** button. Try again when the **"Link lost"** banner
  has gone.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **Only Streets, Minimal, Dark and IGN Plan can be taken offline.** Satellite, Topo, IGN
  Ortho and Humanitarian stay grey without a network.
- **"No perimeter declared".** The coordination hasn't set the covered
  area yet. Ask an Admin.
- **"Choose Streets, Minimal, Dark or IGN Plan."** The chosen basemap can't be taken
  offline. Change basemap, then download.
- **"Too large for IGN Plan".** The Perimeter is over the IGN Plan limit. See
  [Take the IGN Plan offline](#plan-ign-pour-la-forêt-et-la-montagne).
- **The map is grey outside the covered area.** Only the Perimeter is downloaded. Without
  a network, a green line marks its edge.
- **Old positions are missing.** The phone keeps unsent positions for three days at most,
  and 20,000 at most.
- **"Queue full".** The phone keeps 200 queued actions at most. Beyond that, the action is
  not kept: do it again when the network is back.
- **During a Pause, the position is not recorded.** With or without a network.
