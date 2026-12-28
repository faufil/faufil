---
title: Journal and export
sidebar_position: 1
icon: notebook-text
description: Read back what happened and export it.
share_description: "Read an Operation's Journal, add an entry to it and export it."
gestes: true
hide_table_of_contents: true
---

# Journal and export

## What it's for {#à-quoi-ça-sert}

The Journal is the Operation's log. No entry is ever edited or deleted. It is the reference record
for the debriefing, and the export turns it into a document to file or pass on.

:::cartes

- **Manual** An entry written by an Operation Admin or Editor.
- **Automatic** An entry written by Faufil at each event, from a sign-in to an Alert.

:::

## Turn it on {#activer}

The Journal has nothing to turn on. All participants of the Operation read it, according to the
visibility of each entry. Writing an entry and exporting are reserved to the Operation Admin and
Editor.

## Coordination side {#côté-coordination}

::groupe[Read back]

### :icone[notebook-text] Read the Journal {#lire-le-journal}

The **Journal** tab lists the entries, most recent at the top, grouped by day.

1. Open the **Journal** tab of the Operation menu.
2. Hover over a line, or click it, to read the whole entry.

[The Journal tab: the entries of Wednesday, December 23, with their time and level, next to the map](/img/captures/en/coordination/journal.webp)

**Example.** "4x4 Die a vu Citerne de Sallières.", at 03:05:33 PM, carries the gear of automatic
entries.

:::details

Each line carries a dot in the level's color, the time, then the start of the text. A manual entry
or a message opens with its author's photo and name in bold, and any other automatic entry with a
gear. New entries arrive without reloading the page, at their time: a message written without a
network at 2:02 PM and received at 5:31 PM goes among the 2:02 PM entries.

The whole entry gives the author, date and time, kind, text, visibility, level and target. An
entry has one of these visibilities:

- **Protected**: only the participants of its author's Organization see it.
- **Operation**: all participants see it.

#### Levels {#les-niveaux}

| Level | Color |
| --- | --- |
| **Low** | blue |
| **Minor** | green |
| **Major** | yellow |
| **Critical** | orange |
| **Severe** | red |

A **Critical** or **Severe** line also carries a colored edge, and an alert icon in its detail.
Only a manual entry can have no level: its dot is gray.

An automatic entry always gets a level. An SOS is **Severe**, a Check-in missed or a Signal lost
is **Critical**, as is an Alert nobody has taken charge of after 10 minutes. A low battery is
**Major**, as is an **Urgent** message from coordination.

#### What gets written automatically {#ce-qui-sécrit-tout-seul}

- **Sign-ins**: a session opened on Faufil Coordination or the Field App.
- **Operation**: a change of progress (start, closing, reopening), a change of settings (name,
  Perimeter, Permissions, SOS and solo), the choice of Alert Responders. A settings change makes
  a single entry, with the Admin who made it.
- **Participants**: an Invitation sent or accepted, a participation link created, revoked or
  used, a public link created, renewed or revoked.
- **Assets**: creation, edit, deletion, change of status or Team, and each assignment, including
  an Asset change made from the field.
- **Teams, beacons and types**: a Team created, renamed or deleted, a beacon added or removed,
  an Asset, POI or Zone type created, edited or deleted.
- **Map**: a POI created, edited or deleted, a Zone created, lifted or deleted, an import or a
  Layer added, moved or deleted.
- **Control**: dispatching an Asset to a POI, its acknowledgment, the arrival, the withdrawal,
  and each update of a tour.
- **Messages**: each message, and the removal of a photo or a PDF ("Image removed", "Document
  removed", without the file name).
- **Safety**: an Alert opened, taken charge of or closed, and the steps of a Solo Outing.
- **Exports**: each Journal export, see [Export the Journal](#exporter), and each data export,
  see [Export the Operation's data](#exporter-les-donnees).

:::

### :icone[list-filter] Search and filter {#chercher-et-filtrer}

The **Search…** field finds a word in the text or the target, ignoring case.

1. Type a word in **Search…**.
2. Click **Filter**, then tick a level, a kind, a target or a period.
3. **Reset** clears the filters and the search.

[The Journal's Filter menu: the Level, Nature and Target sections](/img/captures/en/coordination/filtrer-le-journal.webp)

**Example.** With **Critical** and **Severe** ticked, only the most serious entries are left, such
as an SOS or a missed Check-in.

:::details

The **Filter** button opens four sections:

- **Level**: the five levels, and **No level**;
- **Nature**: **Manual** or **Automatic**;
- **Target**: **Asset**, **POI**, **Zone**, **POI assignment**, **Message**, **Invitation**,
  **Join link**, **Public link**, **Import**, **Layer**, **Source**, **Team**,
  **Beacon**, **POI type**, **Zone type**, **Asset type**, and **No target**;
- **Period**: **From** and **To**, with a date and a time.

Boxes ticked in the same section add up; sections combine with each other. The button shows the
number of active sections.

:::

::groupe[Write and export]

### :icone[pencil] Write an entry {#écrire-une-entrée}

A manual entry records what Faufil does not see: a decision, a call, something observed.

1. Type in the **Write an entry…** field.
2. Choose the visibility: **Protected** (default) or **Operation**.
3. If needed, choose a **Level**: **None** by default, or from 1 (Low) to 5 (Severe).
4. Press **Enter** or click **Send**.

[An entry being written under the list: Protected is chosen, and level 2](/img/captures/en/coordination/ecrire-au-journal.webp)

**Example.** "Feu de branches éteint au bois de Laval.", **Protected**, level 2 (Minor).

:::details

The time of the entry is the time it is saved. A manual entry carries no attachment and no
target, and holds 10,000 characters at most. Your name stays attached to the entry, even after
the Operation is anonymized.

:::

### :icone[download] Export the Journal {#exporter}

The **Export** button offers **CSV**, **XLSX (Excel)** and **PDF**.

1. Search and filter if needed: the export uses the current search and filters.
2. Click **Export**.
3. Choose the format. The file is built in your browser.

[An entry is written in the Journal, a search is made, then the export is opened](/videos/app-coordination/journal.mp4 "20 seconds, no sound.")

**Example.** The **PDF** "Log" of the whole Operation, to attach to the report.

:::details

The export holds every entry that matches the search and filters, with no limit.

- The **PDF**, titled "Log", is the document you file and pass on. Its header gives the
  Operation, the participating Organizations, the period, the author of the export, the date it
  was produced and the filters applied. It states that the Journal is immutable, and its pages are
  numbered.
- The **XLSX** has two sheets: **Log** for the entries, to sort and count, and **Export** with
  the same header as the PDF.
- The **CSV** only holds the entries: time in UTC, kind, level number. The filter only shows in
  the file name.

The columns are **Timestamp**, **Received at**, **Type**, **Severity**, **Author**, **Target** and
**Text**. **Received at** is only filled for an entry that arrived late, such as a message written
without a network. The file is named `main-courante-<operation>-<date>`, followed by `-filtre`
when a search or a filter is active.

Each export is written to the Journal, at the **Low** level and visible to the whole Operation,
with its format, its number of entries and its filters. The entry is written even if building
the file then fails: "Export failed. Try again."

:::

### :icone[archive] Export the Operation's data {#exporter-les-donnees}

The Journal holds neither the positions nor the map. The data zip has them.

1. Open **Settings › General**, card **Data**, and click **Export…**.
2. Tick the data you want. All of them are ticked when the window opens.
3. Tick **Include people's names** if needed.
4. Click **Export**: the browser downloads the zip.

[The Export the data window: six data ticked, Include people's names unticked](/img/captures/en/coordination/exporter-l-operation.webp)

**Example.** The **Asset tracks** as GPX, to open in mapping software.

:::details

The button is there for the Operation's Admin and Editor, even once it is closed.

| Data | Files in the zip |
| --- | --- |
| **Asset tracks** | one GPX file per tracked Asset in `traces/`, and `traces.geojson` |
| **POIs** | `poi.kml` and `poi.geojson` |
| **Zones** | `zones.kml` and `zones.geojson` |
| **Positions** | `positions.csv`: Asset, time, latitude, longitude, heading, speed |
| **Assignments** | `affectations.csv`: person, Asset, start, end |
| **Dispatches** | `depeches.csv` |

The zip also holds `LISEZMOI.txt`, which gives the date of the export, the data chosen and, with
names, its author. Tracks are complete, with no smoothing. Times are in UTC, coordinates in
WGS 84. File names and column headers are in French.

The **Include people's names** box is unticked each time the window opens. Without it, each
person becomes « Personne 1 », « Personne 2 », the same in every file, and a temporary Asset
becomes « Moyen temporaire 1 ». A name typed by hand in a POI or in an Asset's name stays as it
is. An anonymized Operation gives « Anonymisé », even with the box ticked.

The zip is named `<operation>-<date>.zip`, and the window closes. Each export is written to the
Journal, at level **Low**, with the data chosen and the names box.

Messages, statuses and the Journal are not in the zip: they are in the Journal export, see
[Export the Journal](#exporter). Layers are not in it either: each one is exported from the
**Layers** tab.

:::

### :icone[smartphone] Read the Journal on a phone {#sur-un-téléphone}

Below 768 pixels wide, the Journal fills the screen.

1. Tap an entry to read its author, date, visibility and target.
2. Tap **Show on map** when the target is a placed Asset, a POI or a Zone.
3. Write at the bottom, in the **Write an entry…** field, then tap the send button.

[The Journal on a phone: the day's entries, then the level, the visibility and the writing field at the bottom](/img/captures/fr/coordination/journal-sur-telephone.webp)

**Example.** You tap "Team 2 at the pass", then **Show on map**: the **Control** tab opens,
with the map centred on Team 2.

:::details

At the top, the magnifier opens **Search…**, followed by **Filter** and **Export**. The filter and
the export open full screen. A new entry appears at the top without moving what you are reading
further down.

:::

## Field side {#côté-terrain}

The Field App does not show the Journal. What you do there is still written to it: sign-in,
change of status or Asset, SOS, Solo Outing, arrival, messages and POIs.

The phone also records technical events there, with the GPS position and the battery: start and
stop of a movement, loss and return of the network.

## Without a network {#sans-réseau}

- **An action made without a network only reaches the Journal once it is sent.** An automatic
  entry is written when the action reaches the server, for example a message or a POI created in
  the field.
- **The phone's technical events are not caught up.** Without a network, they are lost.
- **On the coordination side, there is no queue.** The field empties as soon as you send: if the
  entry does not reach the server, its text is lost and an error message shows.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **An entry with no author is missing from the panel.** This is the case for the automatic
  closing of a trial Operation, and for automatic entries after anonymization. They are in the
  export, with the author "Anonymized".
- **The panel stops at the 200 most recent entries.** Among those that match the filter. Filter by
  period to go further back, or export: the export has no limit.
- **No filter by author or by a specific Asset.** The **Target** filter only sorts by kind of
  target; the search finds an Asset's name in the text.
- **An entry cannot be corrected.** Write a new one that corrects it.
- **« Two exports are already running. »** The server builds two zips at a time at most. Try
  again once one of them has finished.
- **A Member or an Observer reads the Journal without being able to write or export.** The public
  link of a training Operation also shows the **Journal** tab, read only.
- **Anonymization keeps every entry.** It only removes the author of automatic entries, see
  [Closing and data](/apres/cloture-et-donnees#conservation-et-anonymisation).
