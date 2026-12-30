---
title: Layers and imports
sidebar_position: 3
icon: layers
description: Add a land registry, a file, an image.
pastilles: [App Coordination, Admin et Éditeur]
gestes: true
hide_table_of_contents: true
share_description: "Add a land registry, an aerial photo, a drawing or a file from a partner to the map."
---

# Layers and imports

## What it's for {#à-quoi-ça-sert}

[The Layers tab: water reserves as blue discs, darker and larger by volume](/img/captures/en/coordination/calque-attribut.webp "Water reserves, darker and larger by volume.")

Layers add to the map what helps you read the ground: a cadastre, an aerial photo, tracks,
sectors drawn by hand, a file received from a partner.

They serve as background and sketch. An Asset can't be sent to a layer, and routes don't avoid
it. For that, create a [POI](/carte/poi) or a [Zone](/carte/zones), see
[Convert to POI or Zone](#convertir-en-poi-ou-en-zone).

:::cartes

- **A layer** A folder of the tree. It holds objects, sub-layers, tile sources and placed images,
  at any depth.
- **An object** A point, a line or a polygon, with a name, a description and attributes.
- **A tile source** An image shown as is: an aerial photo, a cadastre, a basemap.

:::

All participants of the Operation see the tree, Observers included. An Admin or an Editor of the
Operation, whatever their Organization, draws, imports, arranges and deletes layers and objects.

Adding, editing or deleting a tile source stays reserved to the Admin. A placed image can't be
deleted, see [Place an image](#caler-une-image).

## Turn it on {#activer}

Layers have nothing to turn on. Two sources feed them before the Operation.

- **The Organization's reference layers.** An Organization Admin prepares them in the Organization
  menu, **Operation templates › Reference layers**, with **Add a layer**.

  They give a **Name**, a **Tile URL template**, the **Legend address**, the **Attribution** and
  the **Default opacity**.

  Each new Operation gets a copy when it is created, placed at the root of the tree and shown to
  everyone.

  After that, the copy and the template are independent: changing one doesn't change the other,
  and Operations already created keep their copy.

- **The Operation's Perimeter.** It is optional. The catalog lists the sources that cover it
  first. An OpenStreetMap source is read only within the Perimeter.

  The import wizard compares it with the file's footprint. See
  [Offline](/carte/hors-ligne#activer).

Only tile sources are copied from the Organization. Layers, drawn objects and imports are created
in each Operation.

## Coordination side {#côté-coordination}

Everything sits in a single tree, in the **Layers** tab of Faufil Coordination.

::groupe[Show]

### :icone[eye] Show or hide {#ce-qui-saffiche--la-case-et-lœil}

The box shows or hides a row on your map only. The eye sets what others see when they arrive.

1. Open the **Layers** tab.
2. Check or uncheck the box of a layer, a source or an object.
3. For everyone, click the eye: **Show by default for users** or **Hide by default for users**.

[Layers are shown and hidden, then the settings of one of them are opened](/videos/app-coordination/calques.mp4 "14 seconds, no sound.")

**Example.** You uncheck "Tour en 4x4": the circuit disappears from your map, not from the others'.

:::details

#### The layer tree {#larbre-des-calques}

The **Layers** tab of the rail lists the tree. Each row shows the number of objects and sources it
contains, sub-layers included. **Search a layer or an object** filters by name, ignoring case and
accents, and expands the path to each result.

Clicking a layer or an object frames the map on it. Clicking an object on the map selects it and
expands the tree down to it.

On the map, a layer object doesn't look like a POI: a square with a white edge for a point, a
line with a white edge for a line, a tinted area for a polygon.

The map's **Layers** button collapses or expands the panel when the tab is open. From another
tab, it opens a window with the same tree, the boxes and the legends, and an **Open the tab**
link.

#### The box, the eye, the opacity and the legend {#la-case-lœil-lopacité-et-la-légende}

- **The box** shows or hides the row on your map, and on yours only. The browser remembers this
  choice for this Operation. A row is shown only if it and all its parent layers are checked.
  Checking a layer again puts its sub-items back as they were. A box with a dash marks a layer
  with a hidden part. **Back to the default display**, in the **⋯** menu at the top of the panel,
  clears your choices.
- **The eye**, visible to an Admin or an Editor on layers and sources, sets what others see when
  they arrive. The same setting is called **Shown to everyone** in the layer settings. A new
  import is shown to everyone.
- **The opacity** of a tile source or a placed image is set with the slider that appears under
  the selected row, from 10 to 100 %. This setting stays on your workstation.
- **The legend**: when a source publishes one (population density, rainfall…), the **Legend**
  button under the opacity slider expands the image that explains the colors. The window of the
  **Layers** button shows it under each source.

#### On the public link {#sur-le-lien-public}

The [public link](/concepts/roles-visibilite#lien-public) shows the layers and sources shown by
default, with their objects, placed images and linked layers. The **Layers** box on the map gives
the name and color of each layer, the legend of a layer whose style follows an attribute, and the
**Legend** button of a source that publishes one. The visitor checks nothing and sets nothing. On
a phone, only the map is shown.

A layer hidden by default is not sent to the visitor's browser, nor anything it contains. Its
name doesn't appear in the visitor's Journal either. Hide with the eye what the visitor must not
see.

:::

### :icone[list-tree] Arrange the tree {#ranger-larbre}

Drag a row by its handle, or use the **⋯** menu.

1. Drag the row by its handle. A line shows where it will land.
2. Or open the row's **⋯** menu and choose **Move to…**.
3. Pick the layer that receives it, or **Root**.

[The layer tree: Circuits de veille, Tour en 4x4 and Réserves d'eau, with their handles and menus](/img/captures/en/coordination/calques-arbre.webp)

**Example.** You drag "Col des Caux" from "Circuits de veille" to "Tour en 4x4".

:::details

A collapsed layer opens after half a second of hovering. With the keyboard, Shift + up or down
arrow swaps the row with its neighbor. A layer can't go into one of its own sub-layers, and an
object can't go to the root or into a linked layer.

A layer's **⋯** menu also offers **Rename**, **Settings and style**, **Draw**, **New sub-layer**
and **Delete**. Deleting first says how many sub-layers, objects and image backgrounds go with the
layer. It is permanent.

The **Add** menu, at the top of the panel, creates a **New layer**, opens the catalog (**Add from
the catalog**) or starts a drawing.

#### What the Journal keeps {#ce-que-garde-le-journal}

The Journal keeps the creation, move and deletion of a layer (with a count of what it contained),
the conversion of an object, each successful import, each GeoJSON export and each refresh of a
linked layer. Drawing, editing or deleting an object, renaming a layer or changing its style are
not recorded.

:::

### :icone[palette] Set the style {#régler-le-style-dun-calque}

Color, opacity, size and icon can follow an attribute of the file. The map shows the result
before you save.

1. Open the layer's **⋯** menu, then **Settings and style**.
2. Set what follows.
3. Click **Save**, or **Cancel** to keep the saved style.

:::reperes

- **Color** Eight shades, or the parent layer's. Fixed, or by attribute.
- **Fill opacity** From 0 to 100 %. Fixed, or by attribute.
- **Stroke width** From 1 to 20 px.
- **Point size** Fixed, or in proportion to a number.
- **Icon** None, the same everywhere, or by attribute.
- **Label** None, the object's name or an attribute.

:::

[The settings of the Circuits de veille layer: name, label, color, opacity, stroke width](/img/captures/en/coordination/style-de-calque.webp)

**Example.** The "Réserves d'eau" take a color and a size by their volume, from 10 to 120 m³.

:::details

**Settings and style** opens **Settings for “layer name”**:

- **Name**;
- **Label**: none, the object's name or an attribute, written permanently on the map, or, for a
  sub-layer, **Follow parent**. Overlapping labels are hidden and come back when you zoom in;
- **Color**: eight shades (violet, ochre, sea green, plum, graphite, forest green, olive, mauve),
  or the parent layer's;
- **Fill opacity**, from 0 to 100 %, and **Stroke width**, from 1 to 20 px;
- **Shown to everyone**.

A sub-layer and its objects take the style of their parent layer as long as they don't have one
of their own.

#### By a text attribute {#selon-un-attribut-texte}

Color and opacity are set separately, each as **Fixed** or **By attribute**. By a text attribute,
each value gets its color (or its opacity): the eight most frequent values have their row, with
the number of objects, and the others go into **Others**. Click a color to change it; red and
blue are never given by default.

The classes are saved with the style: a value that appears later falls into **Others** until you
click **Recompute**, which keeps the colors already chosen. An object with no value takes the
layer's fixed color, and a color set on the object itself always wins. For a linked layer, the
values come from the converted file; if it has too many, **Too many values** is shown and only the
known values get their class.

#### Steps and gradient for a number attribute {#paliers-et-dégradé-pour-un-attribut-nombre}

By a number attribute, the layer offers **Steps** (by default) or a **Continuous gradient**. Steps
each hold the same number of objects, five by default, from 2 to 9 as you choose: a value far
from the others doesn't crush them. Each row shows the color, the bounds and the number of
objects; change a bound by typing another value. With fewer distinct values than steps, there are
fewer steps.

The continuous gradient goes from light to dark between a minimum and a maximum that you can
change; beyond them, the object takes the color of the bound. Pick the gradient: violet, ochre,
sea green, then blue and red. For opacity, the steps and the gradient go from one percentage to
another.

Like the classes, the bounds are saved with the style and **Recompute** redoes them. For a linked
layer, the server computes the steps at conversion and at each **Refresh**. A linked layer whose
steps have not been computed yet offers only the continuous gradient: **Refresh** computes them.

#### Point size {#taille-des-points}

**Point size** only appears if the layer or its sub-layers have points. In **Fixed**, a point is a
small square (a small circle for a linked layer). **By attribute** offers the number attributes,
with their smallest and largest value: each point becomes a disc whose area follows the value. A
value four times larger gives an area four times larger, and a radius twice as large.

The radius goes from 5 to 22 px by default, 40 px at most; change both in **Radius from … to …**.
The largest value takes the large radius and is saved with the style: **Recompute** reads it
again. An object with no value, or with a negative value, takes the small radius. The size doesn't
change with zoom. Large discs go under small ones, and a click on a small point sitting on a
large one selects the small one. Size combines with color and label, and also applies to a linked
layer.

#### Icon {#icône}

**Icon** also only appears if the layer or its sub-layers have points. By default: **None**.
**Fixed** gives every point the same icon. **By attribute** offers the text attributes and reuses
the color classes: the eight most frequent values, then **Others**. No class has an icon at
first: click the empty box in front of a value (**Change the icon**) to pick one. A value with no
icon keeps the plain point.

A point with an icon becomes a disc of its color, with the icon in white at the center and no pin
shape: it can't be mistaken for a POI. With **Point size** by attribute, a disc too small to read
the icon loses it and keeps its color. The icon also shows in front of the object in the layer's
list, combines with color, size and label, and applies to a linked layer.

#### The legend {#la-légende}

A layer whose color, opacity, size or icon follows an attribute shows its legend under its name
when you expand it, in the **Layers** tab as in the window of the map's **Layers** button. A
linked layer, which has nothing to expand, shows it directly.

The legend gives the attribute's name, then its classes (color, icon), its steps, the gradient
bar with its two bounds, or three reference discs for size. Each color is written out in full next
to its swatch. **Others** and **No value** only appear if an object is concerned; on a linked
layer, **No value** doesn't appear, since those objects can't be counted. When color and icon
follow the same attribute, the legend makes a single list of them. It changes as soon as you save
the style. A sub-layer that follows its parent's style doesn't repeat it.

#### While you adjust {#pendant-le-réglage}

The map shows the chosen style before **Save**, on your workstation only. The rest of the map
turns transparent, except an Asset in Alert, and stays clickable. **Cancel** puts back the saved
style. Drawing an object or editing its shape dims the map the same way.

:::

::groupe[Draw]

### :icone[pencil] Draw an object {#dessiner-un-objet}

A point, a line or a polygon, drawn by hand in a layer.

1. In the bar above the map, choose **Point**, **Line** or **Polygon**.
2. Click to place each vertex.
3. Double-click or press Enter to finish. Escape gives up.

[A line is drawn point by point in a layer, then named](/videos/app-coordination/en/dessiner-un-objet.mp4 "14 seconds, no sound.")

**Example.** You draw the "Croix de Justin" circuit in the "Circuits de veille" layer.

:::details

The bar appears when the **Layers** tab is open. Two other paths also offer **Point**, **Line**
and **Polygon**:

- the panel's **Add** menu (**Draw a point**, **Draw a line**, **Draw a polygon**);
- **Draw** in a layer's **⋯** menu, to draw directly inside it.

The panel's banner shows the destination layer, with a **Change** link: the one picked with
**Change**, otherwise the layer selected in the tree, otherwise the selected object's layer. With
no destination, the first drawing creates an "Untitled" layer at the root.

- **Undo last vertex** (or Ctrl + Z) removes the last vertex placed.
- A polygon shows its approximate area in hectares.
- A polygon with two sides crossing is refused: draw it again without crossing.

The saved object is called "New point", "New line" or "New polygon", and its sheet opens.

#### An object's sheet {#la-fiche-dun-objet}

Clicking an object, in the tree or on the map, opens its sheet: its type, its area for a polygon,
its layer, then:

- **Name** and **Description**;
- **Style**: inherited from the layer, or custom with **Customize**. **Back to the layer style**
  cancels the customization;
- **Attributes**: name and value pairs. Those of an imported file are listed there. **Add an
  attribute** creates one;
- the author and date of the drawing.

Each field is saved when you leave it. To move the object to another layer, use **Move to…** or
drag its row in the tree.

If someone else saved the same name, description or attributes while you were editing them, your
version replaces theirs. A message warns you, and **See their version** shows what you replaced,
with **Put their version back**.

**Edit the shape** lets you move the whole object and, for a line or a polygon, move a vertex, add
one by clicking the middle of a side, or remove one. **Confirm** saves, **Cancel** or Escape keeps
the original shape.

**Delete**, in the sheet or the object's **⋯** menu, erases it after confirmation.

A Member or an Observer sees the sheet as read-only.

:::

### :icone[map-pin] Convert to POI or Zone {#convertir-en-poi-ou-en-zone}

A point becomes a POI, a polygon a Zone: an Asset can then be sent there. A Restricted Zone or
a Dangerous POI also makes routes go around it.

1. Open the object's sheet, or its **⋯** menu.
2. Click **Convert to POI** or **Convert to Zone**.
3. Pick a Type, then click **Convert**.

[The Convert to POI window for Die nord, with the Water point Type](/img/captures/en/coordination/convertir-en-poi.webp)

**Example.** The "Die nord" reserve becomes a POI of the Water point Type, visible in the Field
App.

:::details

The map frames the POI or Zone created.

- The POI or Zone takes only the object's name. The description and attributes are copied into
  the Journal, not into the POI or Zone.
- The object leaves its layer. The conversion can't be undone.
- A line can't be converted.

A Restricted Zone or a dangerous POI that comes from a conversion reroutes current routes at once,
see [Zones](/carte/zones#effet-sur-les-itinéraires).

:::

::groupe[Import and export]

### :icone[library] Add from the catalog {#ajouter-depuis-le-catalogue}

Several thousand ready sources: aerial photo, terrain, cadastre, hydrography, hazards.

1. Click **Add › Add from the catalog**.
2. Search for a source, or pick a category.
3. Click **Add** on its card.

[The Add a layer window: categories on the left, the sources found for "mobile" on the right](/img/captures/en/coordination/catalogue-de-calques.webp)

**Example.** You search "mobile" and add an operator's 4G coverage, to know where the network
reaches.

:::details

**Add › Add from the catalog** opens **Add a layer**: several thousand sources sorted by category
(aerial photo, basemap, terrain, cadastre and boundaries, hydrography, transport, hazards…). Each
card gives the name, category, provider, coverage and license, and what the source becomes:

- **Tiles**: an image shown as is (XYZ, TMS, WMTS, WMS, ArcGIS image service). **Add** places it
  in the tree and the window stays open. A source already there is marked **Already added**.
- **Objects**: data read by the server. **Add** opens the import wizard already filled in. An
  OpenStreetMap source reads only the Perimeter and asks for it to be set.

**Mobile coverage.** Searching "coverage" or "Arcep" gives the 4G coverage published by Arcep, the
French telecom regulator, one source per operator: Orange, SFR, Bouygues Telecom and Free Mobile,
in mainland France. It is an **Objects** source: the import wizard shows only its **Name**, its
**Source** and its **Size**, 140 to 180 MB. The file is copied to the server as it is and becomes
a [linked layer](#calques-liés), read only. **Refresh** downloads it again from its address.

The search ignores accents. In an Operation that has a Perimeter, the sources that cover it come
first. **In**, at the top of the window, picks the layer that receives the source. The catalog
ships with the application: searching contacts no outside service. At the bottom, **Import a
file** opens the import wizard, and **Custom tile address** lets you enter a source missing from
the catalog.

An Admin sees the whole catalog. An Editor finds only the **Objects** sources, without the custom
address. In the Organization's Reference layers, the window offers only tiles.

A tile source's **⋯** menu offers **Edit source** (name, address, legend, attribution, opacity)
and **Delete**, to the Operation Admin only.

:::

### :icone[upload] Import a file or an address {#importer-un-fichier-ou-une-adresse}

GeoJSON, KML, GPX, GeoPackage or zipped shapefile, 200 MB at most, or the address of a source.

1. **File.** Click **Import**, then drop the file or enter the address.
2. **Content.** Check the number of objects, the attributes and the footprint on the small map.
3. **Destination.** Objects in a layer, or POIs and Zones.

[A file is chosen, checked, then added to the map as a layer](/videos/app-coordination/en/importer-un-fichier.mp4 "12 seconds, no sound.")

**Example.** A partner sends the water reserves as GeoJSON: they arrive in the "Réserves d'eau"
layer, with their volume.

Beyond 2,000 objects, the source becomes a [linked layer](#calques-liés), read-only.

:::details

**Import**, at the top of the tab, opens **Import a file**, in three steps. It is reserved to an
Admin or an Editor of the Operation.

1. **File**: drop a GeoJSON, KML, GPX, GeoPackage or zipped shapefile, 200 MB at most. A PNG or
   JPG image opens placement, see [Place an image](#caler-une-image). Or enter a **Source
   address**, pick the **Format** (GeoJSON, WFS, Overpass, ArcGIS FeatureServer, VRT, GPX,
   GeoPackage, Zip) and tap **Read this address**.
   - A GPX, from a watch or a hiking GPS, gives its waypoints as points, its routes and tracks as
     lines, with their name and description. Times of passage and altitude are not kept, because
     the whole Operation sees the layer. A track with breaks gives one line per piece. A track of
     more than 5,000 points is reduced to 5,000 points, keeping its shape.
   - Faufil guesses the format from the address when it can. For a WFS, it lists the server's
     layers, which you can filter by name. Versions 1.0, 1.1 and 2.0 are read.
   - Only public addresses on the Internet are accepted. An address that leads to a private
     network is refused (**Address refused**): export the data to a file and import the file.
   - If the source doesn't answer, a message says why: **Server unreachable**, **Unknown
     layer**, **Output format not supported**, **Empty answer**, **The source is not
     answering**.
2. **Content**: the number of points, lines and polygons, the attributes, the coordinate system
   recognized (conversion is automatic) and a small map of the footprint, with the Perimeter as a
   black frame. Objects with invalid geometry are reported and ignored. An object in several parts
   counts as that many objects.
3. **Destination**:
   - **Objects in a layer**, by default: **Layer name**, **Put in** and **Color**. The objects
     can be edited and keep all the file's attributes.
   - **POIs and Zones**: for a file or an address of 2,000 objects at most, with at least one
     point or polygon. The objects are the ones the server read, already converted: a polygon in
     several parts gives one Zone per part, and only those of the Perimeter go when **Keep only
     the objects inside the Operation's Perimeter** is checked. A POI takes its name from the
     `name`, `nom`, `title`, `titre`, `label` or `libelle` attribute. The import batch wizard
     matches an attribute to the POI Types, or gives every point the Type chosen under **No
     mapping**, and gives one Zone Type to all polygons. Lines are ignored. The batch name
     starts as the proposed layer name. **Back** returns to the **Destination** step without
     reading the source again. The batch shows up in the **Points of interest** tab, **Imported
     batches** section, where you can archive or delete it.

     When the option is greyed out, its reason shows: more than 2,000 objects, a source with
     lines only, or a PMTiles file, which can only be added as a layer.

#### Linked layers {#calques-liés}

Beyond 2,000 objects, the source becomes a **linked layer**, read-only: the server prepares a
light version of it for the map (**Create the linked layer**). The POI and Zones destination is
greyed out. When keeping only the objects that touch the Perimeter is enough to get back to
2,000 or fewer, a **Keep only the objects inside the Operation's Perimeter** link offers it: the
objects are then copied into an ordinary layer and can be edited, or become POIs and Zones.

In the tree, a linked layer carries the **read-only** badge and its state: conversion in
progress, failure, or number of objects. The map stays usable during the conversion. Clicking an
object of a linked layer opens a bubble with its attributes.

A linked layer's sheet gives the **Source**, the update date (**Updated**), the **Size** and the
author (**Added by**).

- **Refresh** runs the conversion again: from the same address, or with a new file of the same
  format for a layer that came from a file. If it fails, the error message is shown in the sheet.
- **Remove** deletes the layer after confirmation.

You can't draw in a linked layer.

:::

### :icone[image] Place an image {#caler-une-image}

A site plan or a scanned map, laid on the map in the right place.

1. Click **Import**, then drop a PNG or JPG image of 20 MB at most.
2. Drag the image, pull a corner to scale it, rotate it with the round handle.
3. Give it a **Name**, pick **Put in**, then click **Confirm placement**.

[An aerial photo from IGN is placed on the map, enlarged, then saved](/videos/app-coordination/en/caler-une-image.mp4 "15 seconds, no sound. Photo: IGN.")

**Example.** The scanned plan of the Local de l'association is lined up with the streets of Die.

:::details

The **Place an image** panel opens and the image appears in the center of the map, half
transparent:

- drag it to put it roughly in the right place;
- pull a corner to make it bigger or smaller, the opposite corner doesn't move;
- rotate it with the round handle above;
- lower the **Opacity** to line up roads and banks with the map.

**Start over** puts it back in the center of the view. The image is saved on the server without
its metadata (a photo taken with a phone loses its GPS position), and all participants see it in
the same place. Beyond 8,192 pixels on a side, it is reduced to that size. Beyond 100 megapixels,
it is refused.

The image follows the box and the eye like a tile source, and its opacity is set the same way. To
move it later, choose **Re-place** in its row's **⋯** menu; **Start over** then puts it back where
it was.

Placing an image is reserved to an Admin or an Editor of the Operation. The Journal records it as
an import.

A placed image can't be removed from the tree: its **⋯** menu has no **Delete**, not even for the
Admin. Hide it with the eye, or put it in a layer that you hide.

:::

### :icone[download] Export as GeoJSON {#exporter-en-geojson}

The objects of a layer and its sub-layers, in a file to open in QGIS or to import again.

1. Open the layer's **⋯** menu, then **Export as GeoJSON**.
2. Keep or change the **File name**.
3. Click **Export**.

[The Export "Circuits de veille" window: 3 lines, the suggested file name](/img/captures/en/coordination/exporter-un-calque.webp)

**Example.** "Circuits de veille" gives the file `circuits-de-veille-2026-12-24.geojson`, with its 3
lines.

:::details

The export is offered to an Admin or an Editor. The file contains all the objects of the layer and
its sub-layers, with:

- their attributes;
- their style as shown (`faufil_couleur`, `faufil_epaisseur`, `faufil_opacite`);
- their name and description (`faufil_nom`, `faufil_description`);
- their path in the tree (`faufil_calque`, for example "Comptage Wetlands / Secteurs de
  comptage"), to filter or style in QGIS.

Placed images, tile basemaps and linked layers are not included: the dialog reminds you before
the export. The suggested file name uses the layer's name and today's date; you can change it.
The file is produced in your browser.

Imported again with **Import**, this file gives back the same objects, in the same sub-layers,
with the same name, description and style. A file exported before December 24, 2026 has
`navis_*` attributes instead and imports the same way.

:::

### :icone[smartphone] On a phone {#sur-un-téléphone}

Under 768 pixels wide, the **Layers** tab opens from **More**. The panel under the map lists the
layers with their box, their color and what they hold, for example "3 lines".

- The arrow on the right of a layer shows its objects and sub-layers.
- The **⋯** menu of a layer or an object has the same entries as on a computer. **Move up**,
  **Move down** and **Move to…** replace drag and drop, **Hide by default for users** replaces the
  eye.
- **Settings and style** takes the place of the tree, and the panel goes full screen.

To draw a line:

1. Tap **Add**, then **Draw a line**.
2. Tap the map at each corner.
3. Tap **Finish**.

[On a phone, the Layers panel: Circuits de veille and its three lines, its ⋯ menu open on Move up and Move down](/img/captures/en/coordination/calques-sur-telephone.webp "Map: IGN")

**Example.** "Circuits de veille" checked, "3 lines" under its name, and its **⋯** menu open on
**Move up**.

:::details

- A point takes a single tap. A line needs two corners before **Finish**, a polygon three.
  **Cancel** drops the drawing.
- **Add** also holds **Import a file**, **Add from the catalog** and **New layer**. The file is
  picked on the phone. Import, export and the catalog open full screen.
- The magnifier, next to the title, opens the search.
- An image is moved with the mouse. On a phone, **Save, finish on a wider screen** saves it where
  it is now. On a computer, **Re-place** then moves it into position.
- An Observer has neither **Add** nor the **⋯** menu: the box stays.

:::

## Field side {#côté-terrain}

Layers are not shown in the Field App. For information from a layer to be useful in the field,
[convert the object to a POI or a Zone](#convertir-en-poi-ou-en-zone).

## Limits and common problems {#limites-et-problèmes-fréquents}

- **A linked layer can't be exported.** Its **⋯** menu has no **Export as GeoJSON**, and the
  **Export** button of its sheet is greyed out.
- **Stroke width doesn't depend on an attribute.** Color, opacity, point size, icon and label
  can follow an attribute; the width is the same for all objects of a layer, except for a custom style.
- **A linked layer disappears from the map during a refresh.** And after a failure, even though
  the sheet says the old version stays shown. It comes back when the conversion succeeds.
- **A long conversion blocks other imports.** The server handles one read or conversion at a
  time. A conversion lasts 10 minutes at most. A server restart marks it as failed: run it again
  with **Refresh**.
- **The mobile coverage shows network where there is none.** The operators compute these maps:
  at the bottom of a valley, the phone can stay without network. 4G and mainland France only.
- **A source is too large.** Beyond 200 MB or 300,000 objects, the source is refused.
- **Trial limited to 50 MB.** An Organization on trial has 50 MB for linked layers, placed
  images, layer objects and the Message files of its Operations.

  Beyond that, an import or an image is refused, with the layer's size and the space left; a
  linked layer that goes over once converted fails.

  **Refresh** counts the new version minus the old one, which stays shown if refused. Removing a
  file or deleting a layer frees the space at once.

  Drawing on the map, imports as POIs and Zones, text messages, positions and SOS are never
  blocked.

- **A drawing is refused.** 5,000 vertices at most per line or polygon, 100 attributes at most
  per object.
- **A reference layer added to the Organization doesn't reach Operations already created.** An
  Admin of the Operation adds the same source from the catalog, or with **Custom tile address**.
