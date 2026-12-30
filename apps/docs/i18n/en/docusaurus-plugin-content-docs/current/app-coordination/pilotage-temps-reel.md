---
sidebar_position: 5
title: Real-time control
icon: radar
description: Follow the Assets on the map, live.
share_description: "The screen of an Operation: the live position map and the panel next to it."
---

# Real-time control

An Operation's screen: the live position map, and next to it the panel of the tab open in the
Operation's menu.

[The Control tab: the Assets grouped by Team on the left, their positions and trails on the map on the right](/img/captures/en/coordination/pilotage.webp "Each Asset carries the color of its status.")

## Before and after the opening {#avant-et-après-louverture}

While the Operation is in preparation, a banner under its name reminds you that field positions
will arrive when it opens. An Admin finds **Open the Operation** there, which asks for a
confirmation. If another Admin opens it, the banner changes within 30 seconds.

During the hour after the opening, the banner counts the Assets that send their position: those
with at least one person or a beacon, from which a phone or a beacon has sent a position since
the opening. An Asset placed by hand does not count. **Show the others** filters Control on the
missing Assets, marked "No position". **Show all** removes that filter.

The banner goes away once every Asset sends its position, an hour after the opening, or when you
close it. Once closed, it does not come back in this browser for this Operation.

## The map {#la-carte}

Every position of the Operation's Assets, updated continuously. Each Asset carries the **color
of its status** and leaves a **trail** of its movements.

[Three Assets move on the map, one is centered, then it reaches its point](/videos/app-coordination/suivi-en-direct.mp4 "17 seconds, no sound.")

### Marker stacks {#les-piles-de-marqueurs}

When several Assets and POIs overlap, they form a **stack**.

:::reperes

- **Up to 8 items** A **click** fans them out, clickable one by one. A click on the background
  closes the stack.
- **More than 8** The stack becomes a **single dot carrying its count**. A click zooms in until
  the group splits.

:::

### Search the map {#rechercher-sur-la-carte}

The magnifier, right of the buttons at the top left of the map, opens the search field. The
results come in two sections. Choosing a result brings the map to it and closes the field. Escape
clears the text, then closes the field.

:::reperes

- **In this Operation** The Assets and POIs, filtered by name. They come before the places.
- **Places** Addresses, ranked by closeness to what you are looking at. On a place, **Add as
  POI** creates a POI at that spot. If your instance has no address service, this section stays
  empty.

:::

### Choose the basemap {#choisir-le-fond-de-carte}

The **Map display** button, at the top left of the map, opens a panel with eight basemaps:
Streets, Minimal, Dark, Satellite, Topo, IGN Plan, IGN Ortho and Humanitarian. The panel stays
open when you move or click the map, so you can see what a setting does. It closes with its
button, the cross or Escape.

[The map settings switch from one base map to the next, up to IGN Plan](/videos/app-coordination/fonds-de-carte.mp4 "15 seconds, no sound.")

[Live view on the Ortho IGN basemap: the aerial photo of the Diois under the Assets, POIs and trails](/img/captures/en/coordination/photo-aerienne.webp "Photo: IGN")

- A basemap marked **Online** comes from a service outside your instance.
- The same panel shows or hides Asset names, POI names and the estimated position, shows a
  dispersed crew as a shape or a point, and sets the trail duration and smoothing.
- **Reset** puts all these settings back to their defaults. It leaves the 3D view alone.
- These choices stay specific to your browser.

### See the terrain in 3D {#voir-le-relief-en-3d}

Click **3D**, on the right of the map below the compass. The button spins while the terrain
loads, then the map tilts without changing its center, zoom or orientation. A second click
while it loads cancels it. If the terrain has not arrived after 5 seconds, the map stays in 2D
and shows "Terrain unavailable".

- In 3D, two buttons below **3D** turn the map 45° to the left or to the right. The terrain
  button opens the **Terrain** slider, which makes it stronger, from ×1 to ×3.
- The compass puts north back up and keeps 3D.
- In 2D, the map stays flat: a right-click drag turns it without tilting it. In 3D, it stays
  tilted: no gesture lays it flat. Click **3D** to go back to 2D.
- On a phone, the round **3D** button sits above the map's other buttons. The map turns with two
  fingers, and the **Terrain** slider is in **Map display** while the map is in 3D.

- On a slope, a click in 3D lands far from the point aimed at. So nothing is recorded from the 3D
  view:
  - a drawing tool (Zone, Perimeter, layer object, placed image) lays the map flat while you
    draw, then 3D comes back;
  - an Asset or a POI can't be moved: the message that appears offers **Switch to 2D**;
  - right-clicking the map offers **Switch to 2D to add here** instead of creating.
- Selecting, opening a sheet, assigning a POI and writing a message work as in 2D.
- Each Asset is a signpost set at its exact position: a ring on the ground in the color of its
  status, a pole, then a label with the icon of its Type and its name. An arrow laid on the
  ground, against the ring, shows its heading.
- Two Assets close together stay in place: the label of the second one moves up a step. After
  four steps, it keeps only the icon.
- Badges sit along the top edge of the label. An old position also turns the ring into a dotted
  line, and an Alert surrounds the ring with red waves.
- With names hidden, the label only shows the icon. The name comes back on hover and on
  selection.
- The terrain comes from Mapterhorn, an online service, or from your instance's server if it
  serves it. It is only requested in 3D.
- The 3D view and the chosen terrain stay specific to your browser.

### Reading a marker {#lire-un-marqueur}

An Asset's marker has the color of its status. Its name shows next to it, in a label with a
border of the same color and a dot of that color in front. Past 20 characters, the name is cut
with "…". The full name shows when you hover over the marker.

:::reperes[Badges, each in a fixed place]

- **Top left** Unread messages of the Asset's thread, with their number ("99+" above 99). The
  badge goes away once the thread is read in the Messages tab.
- **Top right** An old position: an amber dot from 10 minutes, red from 1 hour. An
  **Unavailable** or **Out of service** Asset never has this badge: its silence is expected.
- **Bottom left** A Solo Outing in progress, with a footprints icon. White before the next
  Check-in time or during an announced network gap, amber during the grace period.
- **Bottom left, in place of the Solo Outing** An open Alert, in red: SOS (siren icon), Missed
  check-in, No movement or Signal lost (triangle icon). The signal stays when the Alert is taken
  in charge and goes away when it is closed. A low battery does not count.

:::

A grouped dot (more than 8 overlapping items) does not carry these badges. It carries a **red
signal** in its corner when one of its Assets has an open Alert.

The Solo Outing badge and the Alert signal only show for an Admin or an Editor of the Operation.
In the [Replay](/app-coordination/apres-operation), no badge shows.

An Asset sent to a destination without a computed route is tied to it by a straight **dotted
blue line**: route still computing, no route found, no routing service, or sent without a
route. Once the route exists, only the route is drawn. The line goes away on arrival.

### Selecting several Assets {#sélectionner-plusieurs-moyens}

A click on an Asset, on the map or in the Control tab, adds it to the selection or removes it.
**Escape** clears the selection.

:::reperes[To select many at once]

- **Shift + click** On an Asset in the list: every Asset between the last one clicked and this
  one, in list order.
- **Shift + drag** On the map, draws a box. On release, the Assets in the box join the
  selection. Does not work while drawing a Zone, the Perimeter or a layer object.
- **Ctrl + A** (Cmd + A on a Mac) After a click in the list, every Asset shown.
- **A Team's checkbox** All its Assets. It shows a dash when only some of them are selected. A
  click then selects the whole Team.

:::

Shift + click, Shift + drag and Ctrl + A leave out the Assets a filter hides or fades.

## On a phone {#sur-un-téléphone}

Below 768 pixels wide, the panel of Control, Points, Routing and Layers sits over the map, at one
of three heights:

- **at the bottom**: the panel's handle and title, the rest for the map;
- **at half height**, when it opens;
- **full screen**, under the header.

Drag the panel by its handle or its title. Released, it goes to the nearest height; after a quick
swipe, to the next one. A tap on the handle also moves it from one height to the next. The panel
keeps its height when you switch tabs.

"Locate" centers the Asset or the point in the part of the map the panel leaves visible. If the
panel was full screen, it comes back to half height.

### Using the map {#utiliser-la-carte}

Round buttons sit on the right, above the panel:

- **3D**, at the top, tilts the map and shows the terrain. It is green in 3D; tap it again to go
  back to 2D;
- **Map display** and **Layers** open in a panel at the bottom of the screen. The map stays
  visible above it, so you can see the effect of another base map;
- **Center on my position** centers the map on your phone, once the browser is allowed to share the
  position. It is neither stored nor sent to the server.

Zoom and turn the map with two fingers. In 2D, it stays flat. The compass shows up when the map is
rotated or tilted: tap it to put north back at the top, staying in 3D.

The magnifier in the header opens the search full screen: Assets, POI and places. Picking a result
closes the search and centers the map on it.

POI names are hidden by default. The "POI names" setting brings them back on the phone,
without changing what a computer shows.

### Long press {#appui-long}

A long press replaces the right click, on the map, an Asset, a POI or a Zone. The menu opens at the
bottom of the screen, with the same entries. Tapping a POI opens that menu, headed by its name and
type.

### A public link {#un-lien-public}

A public link opened on a phone gets the same layout: the map behind the panel, and the Control,
Points, Messages, Journal and Replay tabs at the bottom. Nothing can be changed there, as on a
computer. The Layers open from the map's Layers button.

## The sections {#les-rubriques}

:::reperes

- **Teams** [Assets and teams](/equipe/moyens-et-equipes#côté-coordination),
  [Statuses and Pause](/equipe/statuts-et-pause#côté-coordination)
- **Send, route** [Send an Asset](/pilotage/envoyer-un-moyen),
  [Routing and tours](/pilotage/routage)
- **Messages** [Messages and notifications](/app-terrain/notifications#côté-coordination)
- **Map** [Points of interest (POI)](/carte/poi), [Zones](/carte/zones),
  [Layers and imports](/carte/calques)
- **Safety** [Alerts and responders](/securite/alertes),
  [Go solo](/securite/partir-en-solo)
- **Journal** [Journal and export](/apres/journal-et-export)
- **Read-only** The Observer and the public link, see
  [Roles](/concepts/roles-visibilite#lien-public)

:::
