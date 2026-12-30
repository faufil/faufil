---
title: Assets and teams
sidebar_position: 2
icon: users
description: Say who is in the field, and with whom.
motsCles: [car, vehicle, truck, ambulance]
share_description: "Create the Assets tracked on the map, assign people to them and group them into Teams."
gestes: true
hide_table_of_contents: true
---

# Assets and teams

## What it's for {#à-quoi-ça-sert}

[Control: the Assets sorted by Team on the left, their positions on the map on the right](/img/captures/en/coordination/equipage.webp "Each Asset has a row in the list and a point on the map.")

:::cartes

- **An Asset** A point tracked on the map: a person, a pair, a vehicle, a drone, a fixed post.
- **A crew** The people on board the Asset. There may be nobody.
- **A Team** Several Assets grouped together, such as the Patrols or the Vehicles. It gives no
  rights.

:::

## Turn it on {#activer}

Creating and editing Assets and Teams is reserved for the Operation's Admin and Editor. An Admin
acts on every Organization, an Editor on their own only.

From the field, anyone can choose their first Asset or change it: this is allowed by default. An
Admin turns it off in **Settings › Permissions**, **Change asset** row.

## Coordination side {#côté-coordination}

::groupe[Prepare]

### :icone[plus] Create the Assets {#créer-les-moyens-et-les-équipes}

One per person, pair or vehicle to track.

1. Open **Settings › Assets and teams**.
2. Click **Create an asset**.
3. Give a **Name**, a **Type**, a **Status** and a **Team**, or **No team**.

[The Create an asset window, filled in for Patrouille Archiane](/img/captures/en/coordination/creer-un-moyen.webp)

**Example.** "Patrouille Archiane", on foot, in the Patrols team.

:::details

On the same page, **Create a team** asks for a **Name**.

The list sorts Assets by Team, with the **No team** group at the end if it holds any Assets. Each
row shows the Type, the **Crew** (or **Nobody**) and the Status.

**Search an asset** looks in the Asset's name, its Type, its crew and its Team, ignoring accents:
"gael" finds Gaël's Asset. Only the Teams with a result stay on screen. With no result, **Clear
search** brings back the whole list.

An Asset's **⋯** menu offers **Edit**, **Move to** another Team, and **Delete**. A Team's menu
offers **Rename** and **Delete**. Deleting a Team does not delete its Assets: they move to **No
team**.

You can also create from **Control**: **Edit**, then **New team**, or **Add an asset** in a Team.

:::

### :icone[user-plus] Assign a person {#affecter-les-personnes}

They get on board an Asset, and the map follows their phone.

1. In **Control**, click **Edit**.
2. On an Asset's row, click **Assign a person**.
3. Type a name, then pick the person.

[In Edit mode, a person is searched by name then assigned to an Asset](/videos/app-coordination/en/affecter-une-personne.mp4 "14 seconds, no sound.")

**Example.** Nina Sabatier is on board Patrouille Valcroissant.

:::details

A person is on board only one Asset at a time in an Operation. In the list, people already on
another Asset show that Asset's name: picking one moves them. Outside Edit mode, **Assign a
person** is in the Asset's **…** menu.

You can also drag. In **Edit** mode, people with no Asset wait under **Unassigned members**. Drag
a person:

- **onto an Asset**: they join its crew;
- **onto Add to team** or **Drop here: no team**: a temporary on-foot Asset is created in their
  name and assigned to them.

A person already on board can be dragged from one Asset to another. **Unassign from Asset** sends
them back to the Unassigned members.

On a person's row under Unassigned members, **Assign** offers an Asset, or **New temporary
asset**. Type a name to filter the list. From the keyboard, the arrows move, Enter picks, Escape
closes.

When you assign elsewhere a person who was on a temporary Asset, that Asset is deleted if it has
no history. If it has one, the question **Archive this temporary Asset?** offers **Archive** or
**Keep**. An archived Asset disappears from the lists, its history remains.

#### When a person changes Asset on their own {#être-prévenu-dun-changement-de-moyen}

There is nothing to approve. A message lets you know: "Camille switches from VSAV 1 to VSAV 2",
or "Camille joins VSAV 2" for a first Asset. **Control** updates, and the Log records the change
in the person's name.

:::

### :icone[upload] Create several at once {#en-créer-plusieurs-dun-coup}

From a past operation, or from a spreadsheet.

1. In **Settings › Assets and teams**, click **Add several assets**.
2. Choose **From an operation** or **From a file**.
3. Tick the Assets to add, then confirm: **Reuse 12 assets** or **Import 38 assets**.

[The preview before the import: four Assets ticked, one already present](/img/captures/en/coordination/importer-des-moyens.webp)

**Example.** The Patrols of the previous watch come back for "Veille du massif, Glandasse", with
their Type and their Team.

:::details

#### From an operation {#reprendre-les-moyens-dune-opération-précédente}

An Asset belongs for good to its Operation and its Organization: the same vehicle in two
Operations makes two Assets. To avoid creating them again one by one, reuse them from a previous
Operation.

**From an operation** copies your Organization's Assets from an Operation you are a member of.
Pick the **Operation**: the most recent one is preselected. A Team's box ticks all its Assets. An
Asset that already has the same name in this Operation is marked **Already present** and is not
ticked.

[Reusing the Assets of a previous operation, sorted by Team](/img/captures/en/coordination/reprendre-des-moyens.webp)

An Admin who manages several Organizations first picks the **Organization**. When no previous
Operation has an Asset to reuse, the window shows **No previous operation**. If the list is empty,
**Add several assets** also shows in the middle of the page.

Each reused Asset keeps its name, its Type and its Team. A Type or a Team missing from this
Operation is created. The Asset arrives **Available**, with no crew or position, and has no link
left with the original: renaming or deleting one does not touch the other. Temporary Assets,
archived Assets and fake assets are not offered. The Log records a single line, such as:
12 moyens repris de « Comptage de janvier ».

#### From a file {#importer-des-moyens-depuis-un-fichier}

1. Drop or choose the file. **Download a template** gives a CSV with the columns `Name`, `Type`
   and `Team` and two example rows. For a workbook with several sheets, pick the **Sheet**.
2. Check the **Name**, **Type** and **Team** columns. They are recognized by their title, in
   French or English, ignoring accents and case. Only the Name is required. Untick **The first
   row holds the titles** if the file has none.
3. For each Type value that no Type of the Operation carries, choose a Type, or **Do not
   import**. Nothing is chosen for you. Without a Type column, one choice applies to the whole
   file.
4. Check the preview. A line in error cannot be ticked and shows its line number in the file:
   **Empty name**, **Name too long** (over 100 characters) or **Type to choose**. An Asset that
   already has the same name in this Operation is marked **Already present**, a name repeated in
   the file **Duplicate in the file**: they are not ticked, and you can tick them.
5. Click **Import 38 assets**. The message gives the number of Assets imported and of lines
   skipped.

The file is a `.xlsx` or a `.csv` of 2 MB and 500 rows at most. A CSV can be separated by `;`,
`,` or a tab, in UTF-8 or in the encoding Excel uses in French. For a `.xls`, save the file as
`.xlsx` or `.csv` from your spreadsheet. A computed cell gives its displayed value. The file is
read in your browser: the server only receives the ticked lines.

A Team missing from the Operation is created. The Asset arrives **Available**, with no crew or
position. The Log records a single line, such as: 38 moyens importés depuis un fichier.

:::

::groupe[Follow]

### :icone[list] Read the list of Assets {#la-carte-dun-moyen}

One row per Asset in **Control**, with its status, its battery and how old its position is.

:::reperes

- **Under 10 minutes, in gray** The position is recent.
- **From 10 minutes to 1 hour, in amber** The phone may have lost the network.
- **Over an hour, in red** Try to reach the person.

:::

[The list of Assets: 4x4 Laval seen 18 minutes ago, VTT de liaison seen 1 hour ago](/img/captures/en/coordination/dernier-contact.webp)

**Example.** VTT de liaison shows **Seen 1 h ago** in red: coordination calls its crew.

:::details

Each Asset takes two lines, with a stripe in the color of its status on the left edge.

- **Line 1**: the name, the number of unread messages, the crew's photos, then the chevron that
  expands the crew (absent for an Asset with no crew). Up to 3 people, each has a photo; past
  that, 2 photos then "+N". A person with no photo shows their initials. Hover the photos to read
  the names. When you hover the card, it turns light gray; **Locate** and "…" take the place of
  the photos. On a touch screen, "…" stays next to the photos and its menu starts with
  **Locate**. Expanded, the crew shows each person's photo.
- **Line 2**: the Solo Outing if there is one, the status, then what the status calls for.
  - **En route**: the destination, the distance and the estimated arrival time
    ("1.2 km · 8 min"). Without a computed route, the distance is given as the crow flies
    ("~1.2 km") and with no duration.
  - **Active** on a POI: the POI and the time spent on site.
  - **Available**: the lowest battery in the crew (in amber below 25 %).
  - **Unavailable** and **Out of service**: **Seen … ago**, see below.
  - An Asset nobody is assigned to: **No user**, after the status, with or without a position.
    A destination or an Alert comes first.

Hover over line 2 to read the same information as one sentence.

In **Messages**, the thread of an Asset with no user says so under its name, and above the field:
**No user. Nobody will read this message in the app.** The message is still sent.

When you hover, a circle appears at the corner of the Asset's icon. A click on the Asset or on
this circle selects it: the circle turns green and checked, and the Asset's card turns pale
green. With the keyboard, Tab reaches the circle and Space checks it. The list fades no Asset;
only the map fades the others.

**Asset in Alert.** While an SOS, Check-in missed or Signal lost Alert is open on an Asset, its
card gets a light red background, with no border, and selecting another Asset does not fade it
on the map. Line 2 starts with a red badge ("SOS · 2 min", "Check-in missed · 18 min", "Signal lost ·
32 min"), whose duration counts from when the Alert opened. It replaces the Solo Outing chip and
the **Seen … ago**. A low battery Alert does not change the card. The badge can be reached with
the keyboard and its tooltip gives the full sentence, with the last position. See
[Alerts and responders](/securite/alertes).

In a Team header, "X available of N" counts the Available Assets. A Team with no Asset only
appears in Edit mode. In an expanded crew, a dot and a time in amber flag a position older than
10 minutes, and the battery turns amber below 25 %.

#### Track last contact {#suivre-le-dernier-contact}

An Asset's card shows **Seen … ago** as soon as its last position is more than 2 minutes old:
gray up to 10 minutes, amber from 10 minutes to 1 hour, red beyond that.

From 10 minutes on, **Seen … ago** replaces the distance and arrival time of a trip, as well as
the battery. The destination stays shown. An Unavailable or Out of service Asset only shows
**Seen … ago**, always in gray. During an Alert, the Alert badge takes its place.

#### Compact view {#affichage-compact}

In the "⋯" menu at the top of the panel, **Compact view** reduces each Asset to one line: the
status color, the name, the estimated arrival time of an En route Asset that has a route, the
contact and the status. An Alert badge takes the place of the ETA, Contact and Status columns
there. The same menu expands or collapses all crews, and **Help on positions** explains how fresh
a position is. An Asset nobody is assigned to shows the "No user" icon after its name.

[The compact view: one line per Asset, with the contact and the status](/img/captures/en/coordination/vue-compacte.webp)

The **Contact** column gives the age of the last position ("14 m", "2 h"): gray, then amber from
10 minutes, red from 1 hour, and always gray for an Unavailable or Out of service Asset. During a
Solo Outing, it gives the time left before the check-in, or the delay ("+3 m"); during an
announced network outage, a crossed-out network icon and the end time.

A click on the line selects the Asset, and hovering shows **Locate** and "…". The crew does not
expand. **Detailed view**, in the same menu, goes back to the usual view, and the browser
remembers your choice. **Edit** switches back to the detailed view while you edit.

:::

### :icone[smartphone] The list on a phone {#sur-un-téléphone}

Below 768 pixels wide, each Asset fits on one line: its icon, its name, then the line 2 described
above. The unread messages of its thread are on the right.

Tap the line to open the Asset's sheet, where **Locate** and "…" are. Tapping an Asset on the map
opens its sheet too.

The statuses are pills with their count, on a line that scrolls. Tap one to filter the list. The
panel's "…" menu holds **Filters**, which opens the search, **Add people** and **Edit**. There is
no compact view on a phone.

**Select** adds a box in front of each Asset and each Team. Tap a line, or an Asset on the map, to
tick it.

The bottom bar then shows how many Assets are chosen, **Send to a POI**, **Status** and "…" for
the other group actions. **Done**, or the browser's back button, empties the selection and brings
back the tabs.

**Edit** opens the panel full screen. There is no drag and drop on a phone: one button assigns a
person, another moves the Asset to another Team.

### :icone[panel-left] Open an Asset's sheet {#la-fiche-dun-moyen}

In an Asset's "…" menu, or with a right-click on the map, choose **Open sheet**. The sheet takes
the place of the list and the other Assets fade on the map.

[The sheet of 4x4 Die: its destination, the next points of its Tour, its position and its crew](/img/captures/en/coordination/fiche-moyen.webp)

**Example.** 4x4 Die is driving to Citerne de Sallières. Its sheet gives its arrival time, then the
next two water tanks of its Tour.

:::details

The map keeps its size. Assets with an open Alert do not fade. If the Asset is off screen, the map
moves to it without changing the zoom.

**← Control**, or the browser's back button, returns to the list with its filters. The page
address opens the same sheet: copy it to send it to another member of the operation.

At the top of the sheet: the type, the Team, the status (an Admin or an Editor changes it in one
click), then **Send**, **Message**, **Locate** and the same "…" menu as in the list.

#### "Now" {#ce-que-montre-maintenant}

The tab updates live. Each block appears only when it applies to the Asset, in this order:

- First, what is urgent: an open Alert, in red, with **Take charge** and **Dispatch an asset**; a
  position older than 10 minutes, in amber, with the crew's lowest battery; a Pause.
- **Destination**: the estimated arrival time, the distance left, the progress, the departure
  time and when the crew saw it. Once there: **On site**, and since when.
- **Solo outing**: the next and the last check-in, the planned end, and **End**.
- **Next points** of the Tour, with **Send to the next point** and **Open routing**.
- **Position**: its age, its accuracy, the speed and the coordinates, to copy. Without a
  position: **Place on map**. During a Pause, only the time of the last position.
- **Crew**: each person on board, since when, and their battery. Nobody assigned: **No user**.
  **Assign a person** is to the right of the title.
- **Last message**, with **Reply**.
- **Last trip**: its destination, its times, its distance and its duration. It does not appear
  while the Asset is on its way. **See trip** opens the "Trips" tab.

#### Place by coordinates {#placer-par-coordonnées}

A position read out on the radio or received by SMS places the Asset on the map.

1. In the Asset's **⋯** menu, click **Place by coordinates**.
2. Type or paste the coordinates. The format recognized shows under the field, and the point on
   the window's map.
3. Set **Read at** and **Received by**, then click **Place the Asset**.

**Example.** Patrouille Valcroissant reads out "31T 691763 4956824" on the radio at 15:08. The
window shows **1.2 km from its last position**.

Six formats are recognized: decimal degrees, degrees and minutes, degrees minutes seconds, UTM,
MGRS and Lambert 93. **Format** imposes one. A text that reads two ways, a UTM without its band
letter for example, asks which reading is meant.

**Read at** is the current time when the window opens. A time later than now is taken as
yesterday's. A position older than the one on the map does not move the Asset: it goes into its
history and the Journal, and the window says so before anything is sent.

Only Admins, and Editors for their own Organization's Assets, have this command. It does not
exist on a closed Operation. It needs no SMS number.

#### "Trips" {#ce-que-montre-trajets}

A Trip is one move of the Asset, read from its positions. A Dispatch makes a single Trip, from the
moment it is sent to the arrival or the cancellation, stops included. Outside a Dispatch, a Trip
starts when the Asset starts moving and ends at the first 5-minute stop. It then shows as **No
destination**.

The tab lists the day's Trips, most recent first, with their times, distance and duration.
**Previous day** loads the day before. The last Trip is open and drawn on the map, which frames
it. A click on another Trip opens that one instead.

An open Trip gives its departure, its stops and how long they lasted, the times with **No
position**, then its arrival. If there was an itinerary, the **Planned** line gives its distance
and duration.

On the map:

- the solid line is the path taken, in the color of the En route status for a Dispatch,
  Available otherwise;
- the dotted line in the same color joins two positions with nothing sent in between: the real
  path is not known;
- the grey dashes are the planned itinerary;
- a label gives the time of the departure, of each stop and of the arrival.

A Trip in progress grows with each position received. For a past Trip, the Asset fades on the
map. **Show all on the map** draws every Trip in the list. When you leave the tab, the drawing
goes away and the Asset's Trace comes back if it was shown.

#### "History" {#ce-que-montre-historique}

The tab shows the Asset's day and where it was at a given time.

At the top, a band shows the day's statuses, each in its color, with the hours below. Hover over
a segment, or reach it with the keyboard, to read the status and its hours.

Below, the list of events, most recent first, with a title for each day: trips sent to a
destination, arrivals, statuses, messages, people getting on and off. Each line gives the time
and, when it is known, who did it. More events load as you scroll down. A new event arrives at
the top without moving what you are reading.

The **Destinations**, **Statuses**, **Messages** and **Crew** filters keep one kind of event.
**All** shows them all, along with the Asset's creation, the Alerts and the solo outings.

On the map, the day's Trips are drawn in a light line. Click an event to see where the Asset was
at that time: **Here at 13:32** marks its position. If the last known position was more than 5
minutes old by then, the label says **Last position at 13:14**. Before the Asset's first
position, nothing shows on the map. Clicking the line again removes the mark.

**Example.** Binôme Laval reported smoke late in the afternoon. The coordinator opens "History",
picks **Messages**, then clicks the 15:32 message: the map shows where the crew sent it from.
**Open thread** under the message opens the conversation with the Asset.

An Observer sees the sheet without any action button, last trip, "Trips" or "History" tab. A
Member or an Actor only sees the actions they are allowed to take. On a closed operation, the
sheet only has the "Trips" and "History" tabs, on the day it closed. There is no sheet on a
public link.

:::

### :icone[user] Open a person's sheet {#la-fiche-dune-personne}

In an Asset's crew, open a person's "…" menu and choose **Open sheet**. In an Asset's sheet, click
a person in the crew.

A person's sheet gives:

- their name, their Role in the operation and their e-mail address;
- **Phone**: the age of their last position, its accuracy and the battery, then a curve of the
  battery since the first position. **View positions** opens the Asset's **Recorded positions**
  window;
- **Assets in this operation**: the Assets the person was assigned to, with the times. A click
  opens the Asset's sheet.

**Change asset** assigns the person to another Asset without dragging them.

:::details

The button at the top of the sheet carries the Asset's name and takes you back to its sheet. If
the person is removed from the operation, the Asset's sheet comes back.

Without a position, the sheet shows **No position received**. If the phone does not give its
battery, the Battery line does not appear.

Only an Admin and an Editor see the e-mail address and the battery curve. An Observer sees the
name, the Role and **Phone**, without the curve. **Change asset** follows the same rights as drag
and drop.

:::

### :icone[smartphone] The sheet on a phone {#la-fiche-sur-un-téléphone}

Below 768 pixels wide, tap an Asset in the list or on the map: its sheet opens in the panel, at
half height, over the map.

1. At the top: the Asset's name, its Team and the age of its last position. **Send** picks a POI
   from the list, full screen, with search. While the Asset is on its way, the button becomes
   **Change POI**.
2. Below, one line each: the status (tap it to change it), the destination with **Cancel**, the
   crew, then the lowest battery on board.
3. Tap a person to open their sheet in the same place. The button at the top goes back to the
   Asset.
4. The cross, or the browser's back button, goes back to the list.

**Example.** Binôme Laval is walking to Fumée aperçue, bois de Laval. Its sheet shows the distance
and time left. **Change POI** sends it elsewhere, **Cancel** stops the dispatch.

:::details

- **Assign a person**, to the right of "Crew", adds a person to the Asset. On a person's line,
  **Remove from the Asset** removes them. These two buttons replace drag and drop and follow its
  permissions.
- Choosing a trip in "Trips" brings the panel back to half height and frames the trip in the
  visible part of the map.
- The Battery line gives the person's name when several phones report their battery. Each
  person's battery is on their own sheet.

:::

### :icone[list-filter] Find an Asset {#filtrer-les-moyens}

By its name, a person on board, its Team or its status.

1. Click **Filters**, at the top of **Control**.
2. Type a name in **Asset, team or person**, or click a status.
3. To get the whole list back, click **Show all**, at the bottom of the list.

[The filters open: three En route Assets stay in the list](/img/captures/en/coordination/filtres.webp)

**Example.** Click **En route**: Binôme Laval, 4x4 Die and 4x4 Laval remain.

:::details

The filter area is hidden when the panel opens. The field searches the Asset's name, the names of
its crew and the name of its Team, ignoring case and accents. Below the field, one chip per status
of the Operation gives the number of Assets with that status. Several chips add up and combine
with the field. Escape in the empty field hides the area.

Hiding the area keeps the filter. The **Filters** button then gets a green border and the number
of active filters: one per status chosen, one for the text.

The Assets left out disappear from the list (so does a Team with no Asset kept) and stay visible,
faded, on the map. The line "N assets hidden · Show all" clears the filter. An Alert on a hidden
Asset stays in the Alerts banner. The filter is lost when you leave the panel and does not apply
in Edit mode.

To send the selected Assets to a POI, see
[Send an Asset](/pilotage/envoyer-un-moyen#envoyer-vers-un-poi).

:::

### :icone[locate-fixed] See an estimated position {#voir-la-position-estimée}

When a phone stops answering, the map shows where the Asset may be.

1. Open the map settings panel.
2. Check **Show estimated position**. The browser remembers your choice.

[The ghost point of Patrouille col des Caux, estimated, seen 14 minutes ago](/img/captures/en/coordination/position-estimee.webp)

**Example.** Patrouille col des Caux has sent nothing for 14 minutes: its ghost point keeps going
towards the Col des Caux.

:::details

The estimate starts 2 minutes after the last position. It stops after 1 hour for a vehicle,
3 hours on foot, and disappears as soon as a new position arrives. The Organization that owns the
Operation can change these durations in [**Settings**](/app-coordination/administration). An
Unavailable or Out of service Asset has none, and Replay shows none.

- **The ghost point** has the Asset's shape and icon, in white with a dotted outline. With a
  route, it follows the route at the Asset's average speed since it left, and stops at the
  destination. Without a route, it moves in a straight line in the last direction, at the last
  speed, linked to the last position by a dotted line. On hover and selection, a label reads
  **Estimated, seen … ago**. A click selects the Asset.
- **The reachable area** covers what the Asset could have reached since its last position. It
  shows on hover and selection for an Asset without a route, and all the time for an Asset in
  Alert.

The Asset's marker stays at its last received position. The estimate is never used for the
Track, the arrival or the Alerts.

#### The position of an Asset with several phones {#la-position-dun-moyen-à-plusieurs-téléphones}

When several people or trackers feed an Asset, its position is worked out from where each of them
is.

- **Crew together**: the position is the average of the positions received. When the Asset is
  moving, an old position counts less than a recent one.
- **Crew dispersed**: two people are too far apart to be in the same place, given the accuracy
  of their GPS and the time between their positions. The position is the center of their places,
  with no heading or speed. If it moves away from the route, the route is not recalculated.

A phone 2 minutes behind the crew's latest position:

- no longer counts if it was with the others;
- keeps its last place for 30 minutes if it was apart, then no longer counts.

A tracker removed from the Asset does not keep its place.

When the crew is dispersed, the center can be where nobody is. The server then looks at each
person's position:

- the Asset arrives at the POI as soon as one person is within 50 m;
- with **Move on to the next POI automatically**, it leaves the POI once the last person has
  gone. A silent phone left on site holds it back for 30 minutes at most;
- an SOS gives the position and battery of the person who sends it.

#### See a dispersed crew {#voir-un-équipage-dispersé}

In the map settings panel, under **Dispersed crew**, choose **Shape** or **Point**. The browser
remembers your choice. **Shape** is the default.

- **Shape**: one round per person, with their initials, or an icon for a tracker. Two people are
  joined by a line, three or more by a shape around them. The Asset's marker stays at the center.
  Hovering over a round shows the full name. A click selects the Asset.
- **Point**: the center only. The Asset's label adds **dispersed**.

A person whose phone stops answering keeps their last place, with a dotted outline and **Seen …
ago**. The shape follows each new position without reloading the page. When the crew is back
together, only the Asset's marker is left. **Locate** frames every place in **Shape**. A
dispersed Asset has no estimated position, and the Replay does not show the shape.

:::

## Field side {#côté-terrain}

### :icone[user] See your Asset {#voir-son-affectation}

The **Me** tab shows your Asset, your status and who is in the field.

[The Me tab: Patrouille Valcroissant and the other Assets in the field](/img/captures/en/terrain/moi.webp)

**Example.** You are in Patrouille Valcroissant, Patrols team.

:::details

Your Asset's card gives its name, its Type and its Team, the other people on board and your
status. Without an Asset, it shows **No Asset assigned** and the **Choose an
Asset** button. If the Operation does not allow Asset changes, it shows **No Asset assigned. Ask
coordination to assign you one.** An Observer only sees **No Asset assigned.**

Further down, **In the field** lists your Organization's other occupied Assets, those with at
least one person on board, grouped by Team: **Your team** first, **No team** last. Your own Asset
is not repeated there. Tapping a row centers the map on that Asset; without a position, the row
shows **No position**.

:::

### :icone[circle-check] Choose an Asset {#choisir-son-premier-moyen}

At the start, if coordination has not given you one.

1. Tap **Choose an Asset**, on the Map, in **Me** or in **Messages**.
2. Tap an Asset, then **Join**.

[The Choose an Asset list, with each Asset's Type, status and crew](/img/captures/en/terrain/choisir-un-moyen.webp)

**Example.** Gaël Morin taps Patrouille Romeyer, then **Join**.

:::details

This button only shows if the Operation allows it. Each Asset in the list shows its Type, its
status and the people already on board.

The assignment is immediate: you can write to coordination right away. The list offers your
Organization's Assets in the Operation that are neither Unavailable nor Out of service. With
nothing to offer, it shows **No Asset available.** If the Operation does not allow it, the Map
shows **No Asset assigned. Ask the Coordinator.**

:::

### :icone[user-plus] Create your own {#créer-son-moyen}

If no Asset in the list suits you, or if it is empty.

1. In the **Choose an Asset** list, tap **Create my Asset**.
2. Keep or change the **Name**, prefilled with yours, and choose a **Type**.
3. Tap **Create**.

[The Create my Asset form: the name Lucie Ferrand prefilled, the Patrouille à pied type](/img/captures/en/terrain/creer-mon-moyen.webp "© IGN")

**Example.** Lucie Ferrand keeps her name, chooses Patrouille à pied and taps **Create**.

:::details

You are assigned to the new Asset right away. It belongs to your Organization, joins its Team if
it has only one, and shows at once in the Coordination App. Other people from your Organization
can join it.

It is a temporary Asset: when the last person leaves it, it is deleted if it has no history.
Creating one needs a network and is only offered without an assigned Asset. If it fails, the app
shows **"The Asset could not be created. Try again."** and keeps what you typed.

:::

### :icone[arrow-left-right] Change Asset {#changer-de-moyen}

For instance when you get into another vehicle.

1. In **Me**, tap **Change Asset**, then pick an Asset from the list.
2. Confirm **Switch to…** with **Confirm**.

[The Switch to Binôme Laval confirmation, over the Me tab](/img/captures/en/terrain/changer-de-moyen.webp)

**Example.** Nina Sabatier leaves Patrouille Valcroissant to join Binôme Laval.

:::details

This button only shows if the Operation allows it. The change is immediate, with no approval. Your
old assignment ends, the new one starts, and coordination is notified.

The list only offers your Organization's Assets that are neither Unavailable nor Out of service.
An Asset that already has a crew can be chosen: you join it.

:::

## Without a network {#sans-réseau}

- **Without a network, I can't change Asset.** **Change Asset** needs a network. The app shows
  **"No connection to the server right now. Try again once the Liaison is back."**
- **Without a network, I can't choose an Asset.** **Choose an Asset** needs a network too. The
  app shows **"No network. Try again later."**
- **The app says the Asset is no longer available.** It became Unavailable or Out of service after
  the list opened. The app shows for instance **"VTT 2 is no longer available."** and offers
  **Choose another Asset**.
- **At coordination, an Asset no longer moves.** Its phone may have lost the network. The Asset
  keeps its last position, and **Seen … ago** keeps growing.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **Shorter ⋯ menu on another Organization's Asset.** An Editor keeps only **Message**, **Send
  to a POI**, **Cancel destination**, the solo outing and **Recorded positions**. The rest stays
  with Admins and the Editors of the Asset's Organization.
- **I left the operation, but my Asset is still there.** **Leave the Operation** from the Field
  App does not free the Asset: it goes Unavailable and the person stays on board. See
  [Statuses and pause](/equipe/statuts-et-pause).
- **I don't have the "Change Asset" button.** The Operation does not allow it. Ask coordination to
  assign you, or an Admin to allow it.
- **I can't rename the Asset I created.** An Asset made with **Create my Asset** cannot be edited
  from the phone: coordination renames it or changes its Type from the Coordination App.
- **My old temporary Asset stayed in the list.** Leaving a temporary Asset with **Change Asset**
  deletes it if it has no history and nobody left on board. If it has a history, it stays in the
  list.
- **The question "Archive this temporary Asset?" does not show.** It only shows for an assignment
  made by coordination, not when the person changes Asset on their own.
- **In Permissions, I have no Change asset switch.** An Editor reads **Allowed** or **Not allowed**
  there. Only an Admin changes this setting.
- **The estimated position is far from reality.** Without a route, it moves in a straight line
  and ignores roads: the ghost point only stops at the edge of the reachable area.
- **The Asset left the reachable area.** The area assumes travel along the ways OpenStreetMap
  knows. An Asset that leaves the paths may have gone elsewhere.
- **The reachable area is a circle.** For a boat, an aircraft, or when route planning does not
  answer, the area is a circle: the last speed multiplied by the time elapsed.
- **An Asset has no ghost point.** A stopped Asset, or one whose direction is unknown, has none.
- **The map no longer follows a crew member.** A phone that goes quiet while with the crew no
  longer counts. If the person then moves away, the map does not show it.
- **The reuse or the import is refused.** **From an operation** copies 200 Assets at most at a
  time, **From a file** imports 500 at most. Both are refused on a closed Operation.
