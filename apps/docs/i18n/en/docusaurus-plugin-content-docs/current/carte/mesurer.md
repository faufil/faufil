---
title: Measure on the map
sidebar_position: 5
icon: ruler
description: Measure a distance, see the distances and travel times between Assets, who arrives first, and how far each one can go.
pastilles: [App Coordination]
gestes: true
hide_table_of_contents: true
share_title: "Measure a distance on the map"
share_description: "Measure on the operation map the distance between points, Assets and POIs, and see the nearest Asset to each."
---

# Measure on the map

## What it's for {#à-quoi-ça-sert}

[The Measure panel open on the map: 2.0 km from Citerne de Laval to Binôme Laval](/img/captures/en/coordination/mesurer-distance.webp "Each leg has its distance, on the map and in the list.")

The map's **Measure** button gives the distance between several points, Assets or POIs, without
leaving **Control**. Nothing is saved or sent: the measure goes away when you close the panel.

## Coordination side {#côté-coordination}

**Measure** is to the right of **Layers**, at the top of the map. On a phone, it is the round button
above the map's buttons. Every role but the Observer has it, while the Operation is open.

### :icone[ruler] Measure a distance {#mesurer-une-distance}

The straight-line distance, point by point.

1. Click **Measure**, at the top of the map.
2. Click the map to place a point, or an Asset or a POI to start from it.
3. Add as many points as you need. The total shows at the top of the panel.

[Three points measured in a straight line, from Citerne de Laval to Binôme Laval](/img/captures/en/coordination/mesurer-distance.webp)

**Example.** From Citerne de Laval to Binôme Laval, by way of a pass: 2.0 km.

:::details

A click on an Asset or a POI does not select it or open its sheet: it places a point there, with
its name in the list. If the Asset moves, the measure follows it.

**Last point** removes the last point placed, **Clear** removes them all. Escape first closes an
open menu, then the panel. Closing the panel clears the measure.

Opening the drawing of a Zone, a layer or the Perimeter closes **Measure**, and the other way
round. In 3D, the map lies flat while the panel is open.

:::

### :icone[footprints] Measure on foot or by vehicle {#mesurer-a-pied-ou-en-vehicule}

The distance and the time along paths and roads.

1. In the **Measure** panel, choose **On foot** or **By vehicle**.
2. Place your points as for a straight line. The points already placed stay.

[On foot: 3.3 km and 55 min along the trail, from Citerne de Laval to Binôme Laval](/img/captures/en/coordination/mesurer-a-pied.webp)

**Example.** On foot, from Citerne de Laval to Binôme Laval along the trail: 3.3 km, 55 min.

:::details

The route avoids active Forbidden Zones and dangerous POIs, like the route of a Dispatch. On foot,
the slope counts in the time.

A leg with no path is drawn as a grey dashed line, with **No path**. The total then starts with
**At least**: it counts that leg in a straight line.

:::

### :icone[waypoints] See each Asset's nearest {#entre-moyens}

The distances or travel times between all the Assets on the map.

1. In the **Measure** panel, open the **Between Assets** tab.
2. Choose **Straight line** or **Travel time**.
3. Hover an Asset, on the map, in Control or in the panel's list, to see only its lines.

[Between Assets, in a straight line: a line to each Asset's nearest, with its distance](/img/captures/en/coordination/mesurer-entre-moyens.webp)

**Example.** Binôme Laval and Drone de veille are 418 m apart: each is the other's nearest.

:::details

A thin line joins each pair of Assets. The line to each Asset's nearest is thick and carries its
value. The list gives, for each Asset, its nearest and the value, nearest first.

Only the Assets shown on the map with a position count, Control filters included. An Out of service
Asset does not count. A grey value comes from a position that is no longer up to date: its tooltip
says how long ago the Asset was last seen.

In **Travel time**, the lines stay straight and carry the time. Each Asset uses the profile of its
type: the time from A to B can differ from the time from B to A. A drone or a boat only has the
straight line: the list shows **No route**. The values are computed again when an Asset has moved
more than 50 m on foot or 200 m by vehicle, at most every 30 seconds (every minute beyond 30
Assets). While they are computed, the previous values stay.

[Between Assets, in travel time: 4 min from 4x4 Die to Guet Pas de Bret](/img/captures/en/coordination/mesurer-temps-de-trajet.webp)

:::

### :icone[flag] See who arrives first {#qui-arrive-en-premier}

Each Asset's travel time to the same place, fastest first.

1. In the **Between Assets** tab, choose the target in **To**: **Point on the map**, a POI or an
   Asset.
2. With **Point on the map**, click the map to place the point. Another click moves it.
3. Choose **Travel time** or **Straight line**.

[Between Assets, to Fumée aperçue, bois de Laval: each Asset with its time, the fastest on top](/img/captures/en/coordination/mesurer-qui-arrive-en-premier.webp)

**Example.** To Fumée aperçue, bois de Laval: 4x4 Laval arrives in 9 min, Binôme Laval in 15 min.
Drone de veille comes last, 710 m in a straight line.

:::details

Each Asset's route to the target is drawn on the map, and its time shows right of its name. It is
the time a Dispatch sent at the same moment would show: the route avoids active Forbidden Zones and
dangerous POIs, and on foot the slope counts.

The 20 fastest are drawn, **Show the next ones** adds 20. Hovering a row of the list brings its
route forward, a click selects the Asset. Measuring sends no one: to send an Asset, use **Send to a
POI**.

An Asset with no path to the target comes last, with **No path**. So does a drone or a boat, with
its straight-line distance. When the target is an Asset, it is not in the list.

When the target or an Asset moves, the ranking follows, at most every 30 seconds (every minute beyond
30 Assets). While the pointer is on the list, the order does not change. If the POI aimed at is
deleted or archived, **To** goes back to **All Assets**.

In **Straight line**, the lines are straight and the list goes from nearest to farthest.

:::

### :icone[table] See every value in a table {#tableau}

The distance or travel time from each Asset to each other one, in a table.

1. In the **Between Assets** tab, with **To** on **All Assets**, click **Open the table**.
2. Choose **Straight line** or **Travel time**, at the top of the table.
3. Hover a cell to see its route on the map.

[The Between Assets table at the bottom of the map: 4 min from 4x4 Laval to Binôme Laval, its route on the map](/img/captures/en/coordination/mesurer-tableau.webp)

**Example.** Row 4x4 Laval, column Binôme Laval: 4 min. The route shows on the map.

:::details

Each row starts from an Asset, each column is where it goes. The greener a cell, the smaller the
value. A cell without a value shows "–": a drone or a boat in **Travel time**, or **No path**
between the two, in its tooltip.

The table takes the bottom of the map and the map reframes to keep every Asset visible. The first
row and the first column stay in place when the table scrolls. Hovering a cell, or reaching it with
Tab, puts its row and column in bold.

**Copy** puts the table in the clipboard, ready to paste in a spreadsheet: times in minutes,
distances in metres.

The cross or Escape goes back to the panel.

:::

### :icone[timer] See how far an Asset can go {#zone-d-acces}

What each Asset can reach in 5, 10, 15 or 30 minutes, from now on.

1. In the **Measure** panel, open the **Access area** tab.
2. Choose one to three durations.
3. Check the Assets. When the tab opens, the Assets selected in Control are already checked.

[Access area of 4x4 Laval: its areas at 5, 10 and 15 min, the rest of the map darkened](/img/captures/en/coordination/mesurer-zone-d-acces.webp)

**Example.** 4x4 Laval checked alone, with 5, 10 and 15 min: three outlines around it, each with
its duration, and the map darker and darker beyond.

:::details

What is out of reach is darkened. With several durations, each step is darker than the previous
one. Choosing a fourth duration removes the oldest one.

With a single Asset checked, each duration has its outline, with the duration written on it. With
several, the shade follows what the Assets reach together: a place that stays dark in the middle is
a gap no one reaches in time. Hover an Asset, on the map or in the list, to see its outline. Each
checked Asset has a black circle on the map.

[Access areas of nine Assets at 15 min: the gaps stay dark](/img/captures/en/coordination/mesurer-zones-de-tous.webp)

The area uses the profile of the Asset's type, **On foot** or **Vehicle**, and avoids active
Forbidden Zones and dangerous POIs. It does not count the slope. It starts from the last known
position: for a position that is no longer up to date, the list shows **Seen … ago**. It is not
the theoretical area of a lost Asset, which says where it may have gone and keeps its own drawing.

The areas arrive one after the other. While some are missing, the count shows for example "12 of
30", and the shade appears only once every area has arrived. An Asset whose area could not be
computed shows **Unavailable** and does not count in the shade.

**Follow the Assets**, checked at first, computes the areas again when the Assets move, at most
once a minute. Unchecked, the areas stay where they are, for comparison.

:::

### :icone[mouse-pointer-click] Measure from a right-click or the selection {#depuis-la-carte}

Open **Measure** with the point, the POI or the Assets already chosen, from a right-click or the selection bar.

1. Right-click the map, an Asset or a POI.
2. Choose **Measure from here** or **See who is nearest**. On an Asset, **Show access area** is
   there too.

[Right-click on the map: Measure from here and See who is nearest, under Create an Asset here and Create a POI here](/img/captures/en/coordination/mesurer-clic-droit.webp)

**Example.** Right-click Fumée aperçue, bois de Laval, then **See who is nearest**: the **Between
Assets** tab opens in travel time to that POI.

:::details

**Measure from here** opens the **Distance** tab with that point placed, instead of the earlier
points. **See who is nearest** opens **Between Assets** in **Travel time**, with that point, POI or
Asset in **To**. **Show access area** opens **Access area** with only that Asset checked, at 15 min.
A drone or a boat does not have this entry.

When Assets are selected, the selection bar offers **Measure** and **Access area**. **Measure**
opens **Between Assets** limited to those Assets: the panel shows for example "3 assets selected",
and **All Assets** goes back to all of them. **Access area** checks those Assets. If the bar runs
out of room, both move into the **⋯** menu.

[The selection bar with three Assets: Send to a POI, Measure and Access area](/img/captures/en/coordination/mesurer-selection.webp)

The measure keeps the Assets selected at the moment of the click: changing the selection afterwards
does not change it.

In 3D, a right-click on the map background first offers to lay the map flat.

:::

### :icone[smartphone] On a phone {#sur-un-téléphone}

Under 768 pixels wide, a crosshair in the middle of the map places the points.

1. Tap **Measure**, the round button above the map's buttons.
2. Move the map under the crosshair, then tap **Add this point**.
3. Near an Asset or a POI, the button takes its name, for example **Add Binôme Laval**. Tapping an
   Asset or a POI on the map adds it too.

[On a phone, the crosshair in the middle of the map, the distance from the last point and Add this point](/img/captures/en/coordination/mesurer-sur-telephone.webp)

**Example.** A point near Molières-Glandaz, then the Local de l'association tapped on the map:
2.0 km.

:::details

The arrow removes the last point, **Clear** removes them all. The cross closes the measure, as does
a tab tapped at the bottom of the screen. The panel keeps its three heights. At the top one the map
is hidden: **Add this point** first brings the panel back to half
height, without adding anything.

**Between Assets** has no table. Tap an Asset or a POI on the map, or a row of **All Assets**, to
make it the target. In the list toward the target, tap a row to bring its trip forward, and tap it
again to take it back. With **Point on the map**, place the crosshair, then tap **Aim here**.

**Copy the table** puts the desktop's table in the clipboard. It is not offered in **Travel time**
toward a target: only the times toward it are computed.

**Access area** has the same durations and checkboxes. Tap an Asset on the map to check or
uncheck it. The Assets already checked at opening come first in the list, and **Follow the Assets**
stays at the bottom of the panel. **30 Assets at most** and **Slope not counted** are written under
the list when they apply. The shade also shows above the panel when it is low.

A long press takes the place of the right click: on the map, an Asset or a POI, **Measure from
here** and **See who is nearest** come after a line, under the other actions. On an Asset, **Show
access area** too. In **Select** mode, **Measure** and **Access area** are at the top of the **⋯**
menu, and leave the mode.

A name that would cover a marker or a value is hidden. The value stays.

:::

## Limits and common problems {#limites-et-problèmes-fréquents}

- **"Route unavailable".** The route service does not answer. **Straight line** still works.
- **No measure in the Replay, on a public link or on a closed Operation.** The button and the
  right-click or long-press entries are not there.
- **25 points at most** per measure.
- **On foot, "Slope not counted".** In **Between Assets**, the time on foot leaves out the slope.
  The **Distance** tab counts it.
- **Beyond 40 Assets**, only the line to each Asset's nearest is drawn.
- **100 Assets at most** for travel times. Beyond that, filter the Control list.
- **30 Assets and three durations at most** in **Access area**. Once 30 Assets are checked, the
  other boxes are greyed out.
- **A drone or a boat has no access area.** Its box is greyed out, with **No route**.
