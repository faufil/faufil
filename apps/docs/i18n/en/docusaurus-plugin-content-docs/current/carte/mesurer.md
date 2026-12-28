---
title: Measure on the map
sidebar_position: 5
icon: ruler
description: Measure a distance, see the distances and travel times between Assets, and who arrives first.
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

**Measure** is to the right of **Layers**, at the top of the map. Every role but the Observer has
it, while the Operation is open.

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

## Limits and common problems {#limites-et-problèmes-fréquents}

- **"Route unavailable".** The route service does not answer. **Straight line** still works.
- **No measure in the Replay, on a public link or on a closed Operation.** The button is not
  there.
- **Not on a phone yet.** Below 768 pixels wide, the **Measure** button does not show.
- **25 points at most** per measure.
- **On foot, "Slope not counted".** In **Between Assets**, the time on foot leaves out the slope.
  The **Distance** tab counts it.
- **Beyond 40 Assets**, only the line to each Asset's nearest is drawn.
- **100 Assets at most** for travel times. Beyond that, filter the Control list.
