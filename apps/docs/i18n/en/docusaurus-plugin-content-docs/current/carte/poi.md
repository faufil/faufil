---
title: Points of interest (POI)
sidebar_label: POI
sidebar_position: 1
app: true
icon: map-pin
description: Place a point everyone can see.
pastilles: [App Terrain, App Coordination, Part au retour du réseau]
gestes: true
hide_table_of_contents: true
share_description: "Place a first aid post, a meeting point or a hazard on the map, and send an Asset there."
---

# Points of interest (POI)

## What it's for {#à-quoi-ça-sert}

[The Points of interest tab: the list of POIs on the left, their markers on the map on the right](/img/captures/en/coordination/points.webp "Every team in the Operation sees the same POIs.")

:::cartes

- **A POI** A point placed on the Operation's map: a first-aid post, a meeting point, a hazard.
  It has a name and a Type (icon and color).
- **A destination** Coordination sends an Asset there. A crew member can send themselves there
  if the Operation allows it. See [Dispatch an Asset](/pilotage/envoyer-un-moyen).
- **A Dangerous POI** Computed routes steer around it, in a circle around it. The POI an Asset
  is heading to is never avoided.

:::

## Turn it on {#activer}

POIs have nothing to turn on, but three Operation settings matter.

- **POI Types.** In **Settings › POI Types**, an Admin or an Editor creates a Type with
  **Create a type**: **Name**, **Icon**, **Color** and **Dangerous by default**.
- **A duplicate name.** A name another Type already has is flagged under the field, not refused.
- **Edit a Type.** Clicking a Type in the list opens its edit panel beside it; **Close** or
  Escape closes it.
- **Unsaved changes.** Moving to another Type, closing the panel or leaving the page asks you
  first.
- **The order of the Types.** Drag and drop to change it. The first four Types are the ones the
  Field App offers first.
- **A new Operation's Types** are copied from the Organization's templates, see
  [Organization catalogs](/app-coordination/administration#catalogues-dorganisation-modèles).
- **Can the field create POIs?** In **Settings › Permissions**, the **Create POIs** switch lets
  a Member or an Actor place a POI from the Field App. It is on by default.
- **Avoid dangerous POI.** In **Settings › Area and routes**: 10 m by default, from 1 to
  20,000 m. The switch turns avoidance off. It only changes route computation: nothing stops a
  crew member from approaching the point.

[The Create a type window: the Name Bergerie, and the icon picker sorted by theme, with its search](/img/captures/en/coordination/types-et-icones.webp)

## Coordination side {#côté-coordination}

Creating, editing, moving and deleting a POI is reserved for an Admin or an Editor of the
Operation. A Member or an Observer sees POIs but cannot change them from Faufil
Coordination.

### :icone[map-pin-plus] Create a POI {#créer-un-poi}

A point on the map that every team sees.

1. Right-click on the map, at the spot you want.
2. Choose **Create a POI here**. The POI takes the first Type in the list.
3. In **Edit POI**, change the **Name**, the **Type** or **Dangerous**.
4. Click **Save**.

[A right-click on the map creates an Observation point, which is then named](/videos/app-coordination/nouveau-point.mp4 "13 seconds, no sound.")

**Example.** A right-click near the Rays, then the name "Source du Rays" and the Point d'eau
Type.

:::details

Three other ways create a POI:

- **Points of interest tab**, **Add to map** section, **Point** button: pick a Type. The POI
  is created at the center of the map, named "New point", then the **Edit POI** window
  opens.
- **Search**: on a place found, the **Add as POI** button creates a POI at that spot, with the
  place's name.
- **From a Layer**: a point in a Layer becomes a POI with **Convert to POI**, see
  [Convert to POI or Zone](/carte/calques#convertir-en-poi-ou-en-zone).

[The Edit POI window: the name Source du Rays, the Point d'eau Type, the Dangerous box](/img/captures/en/coordination/creer-un-poi.webp)

A batch of POIs can also come from a file (GeoJSON, KML, GeoPackage, zipped shapefile) or an
address (a WFS, for example), from the **Layers** tab (**Import**), see
[Import a file or an address](/carte/calques#importer-un-fichier-ou-une-adresse).

The **Dangerous** box takes the value of the chosen Type, then stays editable point by point.
Changing the Type of an existing POI does not change it.

:::

### :icone[pencil] Edit, move, delete {#modifier-déplacer-supprimer}

From a right-click on a POI, or the **⋯** menu on its row.

1. Right-click the POI, or open the **⋯** menu on its row in the **Points of interest** tab.
2. Choose **Edit**, **Mark as dangerous**, **Assign an Asset** or **Delete**.
3. To move it, drag its marker, then click **Confirm**.

[The Edit POI window for Chute de pierres: Danger Type, Dangerous box ticked](/img/captures/en/coordination/fiche-poi.webp)

**Example.** "Chute de pierres" switches to the Danger Type, with **Dangerous** ticked.

:::details

- **Edit** changes the **Name**, the **Type** and **Dangerous**.
- **Mark as dangerous** or **Mark as not dangerous** changes the **Dangerous** box.
- **Delete** asks for confirmation. Deletion is permanent.

During a move, **Cancel** puts the POI back in place. The POI's address is recomputed after the
move.

:::

### :icone[list-filter] Find a POI {#longlet-points-dintérêt}

The **Points of interest** tab lists the Operation's POIs and Zones, in alphabetical order.

1. Open the **Points of interest** tab.
2. Type a name in **Filter by name…**, or pick a Type.
3. Choose **All**, **Points** or **Zones**, or tick **Dangerous**.

[The Points of interest tab: the filters at the top, then the POIs in the map view](/img/captures/en/coordination/points.webp)

**Example.** In view, Arbre en travers du sentier and Chute de pierres carry the ⚠ of dangerous
POIs.

:::details

What is in the map view comes first, under **In view**, the rest under **Elsewhere on the
map**, with the distance to the center of the map. Each row gives the Type, the name, the
address when it is known, and a ⚠ for a dangerous POI.

The **Limit to map view** box also narrows the list. **Reset** clears the filters.

On the map, a dangerous POI carries an orange **!** on its marker.

:::

### :icone[map-pin-check] Keep a temporary point {#le-point-temporaire}

**Go here** creates a "Destination" point, which disappears from the lists once no Dispatch
targets it any more.

1. On the map, right-click the "Destination" point.
2. Choose **Keep this point**.

[The right-click menu on a Destination point, near Molières-Glandaz: Keep this point is in it](/img/captures/en/coordination/point-temporaire.webp)

**Example.** The "Destination" point at Molières-Glandaz stays on the map once kept.

:::details

With Assets selected, **Go here** in the map's right-click menu (or Alt + right-click) creates
a "Destination" POI and sends the Assets there. This point carries the **Temporary** badge.

:::

### :icone[smartphone] On a phone {#sur-un-téléphone}

Under 768 pixels wide, the **Points** tab lists the POIs and the Zones under the map, with
**All**, **Points** and **Zones** at the top. The **Filters** button opens the search and the
other filters.

Tap a row: the map centers on the POI or the Zone, and its actions show under it. For a POI:
**Edit**, **Assign an Asset**, **Mark as dangerous** and **Delete**.

1. Tap **Add**.
2. Move the map to put the pin where you want it.
3. Tap a Type, then type a **Name**.
4. Tap **Add here**.

[On a phone, Add a point: the pin in the middle of the map, the name Fumée au col and Add here](/img/captures/en/coordination/poi-sur-telephone.webp)

**Example.** The pin on the pass, the Fumée Type and the name "Fumée au col".

:::details

The POI is created in the middle of the part of the map the panel leaves visible. Without a
name, it is called "New point". **New type**, after the Types, creates a POI Type.

Edit windows open full screen, and **Save** stays visible at the bottom. **Add** doesn't show
for an Observer.

:::

## Field side {#côté-terrain}

### :icone[map-pin-plus] Place a POI {#poser-un-poi}

The **+** button, at the bottom left of the map, only appears if you can create POIs.

1. Tap **+**, then move the map to put the target on the spot.
2. Tap a Type. **All types** gives the full list.
3. Change the **Name** and **Dangerous** if needed.
4. Tap **Create**.

[A smoke point is placed on the map and named](/videos/app-terrain/signaler-fumee.mp4 "20 seconds, no sound.")

**Example.** Smoke above the bois de Laval: the Fumée Type, **Dangerous** on, then **Create**.

:::details

[The Add a POI sheet: the target on the map, four Types and All types](/img/captures/en/terrain/ajouter-un-point.webp "© IGN")

When you tap **+**, the **Add a POI** sheet opens and a target appears on the map, above the
sheet. The sheet shows four Types, the first ones in the order set by coordination. **All
types** has a search that ignores accents and capitals.

[All types: the search, then every POI Type, the dangerous ones marked Danger](/img/captures/en/terrain/tous-les-types.webp "© IGN")

In **New POI**, the **Name** is the Type's name by default, and **Dangerous** takes the Type's
value. **Change type** keeps the chosen spot.

The POI is created where the target was. Nothing is sent before **Create**: **Cancel** leaves
no trace. A message confirms the result, with the Type's name: "Point added: Water
point", or "Water point not created" with **Retry**.

From search, **Add a POI here** first asks for the Type, then opens the same form, at the place
found and under its name.

:::

### :icone[map-pin] Open a POI {#ouvrir-un-poi}

Its card gives its name, its Type and its address when it is known. A dangerous POI has a
warning triangle on its marker, and its card shows **Danger**.

1. Tap a POI on the map.
2. To head there, see [Dispatch an Asset](/pilotage/envoyer-un-moyen#côté-terrain).

[The card of Fumée aperçue, bois de Laval, with the Go there button](/img/captures/en/terrain/fiche-poi.webp "© IGN")

**Example.** The card of "Fumée aperçue, bois de Laval" offers **Go there**.

:::details

#### Edit or delete {#modifier-ou-supprimer}

**Edit** and **Delete** are in the card's **⋯** menu, on POIs you placed, and on every POI for
an Admin or an Editor. **Edit** opens the same form as creation: **Name**, **Change
type** and **Dangerous**. Changing the Type resets **Dangerous** to the new Type's value.

**Delete** asks for confirmation: the POI disappears for every team. If it is an Asset's
destination, that trip ends.

A POI cannot be moved from the Field App. Ask coordination to do it.

:::

## Without a network {#sans-réseau}

- **POIs already loaded stay on screen.** See [Offline](/carte/hors-ligne).
- **Creating a POI is queued.** The app shows "Water point: sent when the network is back"
  (with the Type's name) and sends it as soon as the link returns.
- **Editing or deleting a POI is refused without a network.** Try again once the link is back.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **Imported POIs are never dangerous.** Whatever their Type. Mark them by hand after the
  import.
- **Deleting a POI also erases the history of its Dispatches.** Past ones included. For a point
  that has been used, leave it in place.
- **An Editor cannot change dangerous POI avoidance or the Create POIs switch.** Only an Admin
  can change them.
- **A Member only edits their own POIs.** And only from the Field App. A POI placed by an Admin
  or an Editor has no author: only an Admin or an Editor can change it.
- **The Create POIs switch is off.** New POIs are blocked, but everyone can still edit or delete
  the POIs they already placed.
- **No description or photo on a POI.** The name is the only text. For more detail, write a
  message.
