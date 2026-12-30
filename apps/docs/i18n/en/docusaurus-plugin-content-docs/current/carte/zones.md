---
title: Zones
sidebar_position: 2
app: true
icon: pentagon
description: Draw a sector, or an area to avoid.
pastilles: [App Coordination, App Terrain, Admin et Éditeur]
gestes: true
hide_table_of_contents: true
share_title: "Zones on the map"
share_description: "Draw an area on the Operation map, and keep calculated routes out of it."
---

# Zones

## What it's for {#à-quoi-ça-sert}

[Control: a red Zone drawn around the bois de Laval, on the map](/img/captures/en/coordination/zone.webp "The color and border come from the Zone Type.")

A Zone is a polygon drawn on the Operation map: a closed-off sector, a danger perimeter, a
search sector. It has a name, a Zone Type (colors and border) and a kind.

:::cartes

- **Restricted** Computed routes go around it. That is the only difference with an
  Information Zone.
- **Information** The Zone is only shown. It changes no route.
- **Active or lifted** A lifted Zone disappears from the map and no longer reroutes. It can be
  reactivated.

:::

All Organizations of the Operation see the Zones, including on the public link.

## Turn it on {#activer}

Zones have nothing to turn on. You need at least one Zone Type, in **Settings › Zone types**.
For each Type, an Admin or an Editor sets:

- the **Name**. A name another Type already has is flagged under the field, not refused;
- **Routes**: **Avoid** (no route goes through the Zone, which is **Restricted**) or **No
  effect** (the Zone is only shown, as **Information**);
- the **Border color**, the **Border style** (**Solid** or **Dashed**) and the **Border
  width**;
- an optional **Fill**.

In the list of Types, the **Routes** column shows **Avoided** or **No effect**.

This choice only applies to Zones drawn afterwards. A Zone already drawn keeps its own, and the
window says so as soon as you change it. To change an existing Zone, see
[Edit a Zone](#modifier-une-zone).

A new Organization has three Zone Types: « Interdite » and « Dangereuse », avoided, and
« Information », with no effect.

The Types of a new Operation are copied from the Organization's templates, see
[Organization catalogs](/app-coordination/administration#catalogues-dorganisation-modèles).
**Use a template** then copies into the Operation a template added since.

## Coordination side {#côté-coordination}

Drawing, editing, raising and deleting a Zone is reserved to an Admin or an Editor of the
Operation.

### :icone[pentagon] Draw a Zone {#dessiner-une-zone}

A polygon placed vertex by vertex on the map.

1. In the **Points of interest** tab, click **Zone** and pick a Zone Type.
2. Click on the map to place each vertex, then close the polygon.
3. In **Create a Zone**, give a **Name** and check the **Effect**: **Restricted** or
   **Information**.
4. Confirm.

[A Feu interdit Zone is drawn point by point, then named](/videos/app-coordination/dessiner-une-zone.mp4 "19 seconds, no sound.")

**Example.** "Bois de Laval", of the Feu interdit Zone Type, as **Information**.

:::details

The **Zone** button is in the **Add to map** section. While drawing, Ctrl + Z removes the last
vertex placed. To give up, click **Zone** again.

The **Effect** is prefilled from the Zone Type, and stays editable. Closing the window without
confirming erases the drawing.

Two other paths create Zones, with the kind of the chosen Zone Type:

- a polygon from a layer, with **Convert to Zone**, see
  [Convert to POI or Zone](/carte/calques#convertir-en-poi-ou-en-zone);
- a file or an address imported from the **Layers** tab (**Import**), with one Zone per part
  of a polygon in several parts.

:::

### :icone[pencil] Edit a Zone {#modifier-une-zone}

Its name, its kind and its Zone Type, or its shape.

1. In the **Points of interest** tab, open the **⋯** menu of the Zone's row.
2. Choose **Edit**.
3. Change the **Name**, the **Effect** (Restricted or Information) or the **Zone type**, then
   click **Save**.

[The Edit the zone window: Bois de Laval, Restricted, Feu interdit Zone type](/img/captures/en/coordination/fiche-zone.webp)

**Example.** "Bois de Laval" goes from **Information** to **Restricted**.

:::details

**Edit shape**, on right-click on the Zone, lets you drag its vertices. **Confirm** saves,
**Cancel** or Escape keeps the original shape. You can't add or remove a vertex, or move the
whole Zone.

:::

### :icone[eye-off] Lift a Zone {#lever-ou-supprimer-une-zone}

A lifted Zone leaves the map and the routes, without being erased.

1. Right-click the Zone, or open the **⋯** menu of its row.
2. Choose **Lift the zone**.
3. To find it again, tick **Lifted zones** in the **Points of interest** tab. Its **⋯** menu
   offers **Reactivate the zone**.

[The Points of interest tab, with the Lifted zones box under the filters](/img/captures/en/coordination/points.webp)

**Example.** The fire is out: lift "Bois de Laval". It no longer reroutes.

:::details

A lifted Zone appears struck through in the list, with the **Lifted** badge.

**Delete** erases the Zone and its history, after confirmation. Prefer raising a Zone that has
been used.

The Journal keeps the creation, raising, reactivation and deletion of a Zone, with their
author. A change of name, kind or shape is not recorded.

:::

### :icone[route] Route around a Zone {#effet-sur-les-itinéraires}

Route calculation goes around active **Restricted** Zones.

[The route of 4x4 Laval passes beside a red Zone, near Molières-Glandaz](/img/captures/en/coordination/zone-evitee.webp)

**Example.** The route of 4x4 Laval runs along the Molières-Glandaz Zone without crossing it.

:::details

The calculation also goes around a circle around each dangerous POI (see
[POI](/carte/poi#activer)). It applies to Dispatches, Tours and **New routing**. Both apps
remind you that routes are a suggestion, not a safety guarantee.

When a Restricted Zone appears or changes shape, current routes that cross it are recalculated
at once. This applies to a Zone that is drawn, converted from a layer, reactivated, switched to
**Restricted**, redrawn, or whose batch is restored.

A Zone that no longer blocks anything (lifted, switched to **Information**, archived with its
batch) triggers nothing at the time: the route's next recalculation goes through it. Changing
the name or the Zone Type triggers nothing.

If no path goes around the Zone, the **Assign an Asset** window shows **No route found** for
that Asset. Faufil doesn't draw a straight line instead.

#### What a Restricted Zone doesn't do {#ce-quune-zone-interdite-ne-fait-pas}

- **It warns no one when an Asset enters it.** It opens no alert, sends no
  notification and writes nothing to the Journal. Watch the map.
- **It doesn't stop anyone going there.** Only the suggested route goes around it.
- **It doesn't warn the field.** The Field App shows the Zone, with no warning when you get
  close.

:::

### :icone[smartphone] On a phone {#sur-un-téléphone}

Under 768 pixels wide, you draw a Zone with your finger.

1. In the **Points** tab, tap **Add**, then **Zone**.
2. Tap a Zone Type, then **Draw**. The panel shrinks.
3. Tap the map at each corner.
4. Tap **Finish**, then give a **Name** in **Create a Zone**.

[On a phone, a four-corner Zone drawn with a finger, with Cancel and Finish above the panel](/img/captures/en/coordination/zone-sur-telephone.webp)

**Example.** Four corners around the Laval woods, then **Finish**.

:::details

**Finish** stays greyed out while the Zone has fewer than three corners. **Cancel** clears the
shape and saves nothing.

**Edit shape**, in the menu you get with a long press on the Zone, shows its corners larger. Drag them, then tap
**Finish**, or **Cancel** to keep the original shape.

Tap a Zone's row to center the map on it and show **Edit**, **Lift the zone** and **Delete**.

:::

## Field side {#côté-terrain}

### :icone[pentagon] See the Zones {#voir-les-zones}

Active Zones are shown on the map, with their name in the center.

1. Tap a Zone to open its sheet.
2. Tap **Close** to close it.

[The Field App map: the Vallon sans réseau Zone with a dashed border, a red Zone around the bois de Laval](/img/captures/en/terrain/carte.webp "© IGN")

**Example.** "Vallon sans réseau" shows with a dashed border, its name in the center.

:::details

Each Zone takes the color, border and fill of its Type. Lifted Zones are not shown.

The sheet gives the name, the Zone Type, and **Restricted zone** or **Information zone**. It
doesn't say whether the Zone is active: only active Zones are on the map.

The route shown to your destination comes from the server: it goes around the same Restricted
Zones as the coordination route.

The Field App doesn't let you draw, edit or lift a Zone.

:::

## Without a network {#sans-réseau}

- **Zones already loaded stay shown.** Even after the application restarts. See
  [Offline](/carte/hors-ligne).
- **A Zone drawn or lifted during the outage does not appear right away.** It shows when the
  network is back.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **A Zone takes up to 15 seconds to appear on the phone.** The Field App reads the Zones
  again every 15 seconds.
- **A shape that crosses itself is accepted.** With no message. Check the shape before
  confirming.
- **No description on a Zone.** The name is the only text.
