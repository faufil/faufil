---
sidebar_position: 3
title: Use the app day to day
icon: map
description: The map, messages and your status, day to day.
motsCles: [profile photo, profile picture, photo, avatar]
share_title: "Use the Field App"
share_description: "The Map, Me, Messages and More tabs, and the app's status banners."
---

# Use the Field App day to day

The Operation name is at the top of the screen. At the bottom, **4 tabs**:

:::cartes

- **Map** Your position, the Team, POIs and Zones.
- **Me** Your Asset, its status and the Team in the field.
- **Messages** The threads with coordination and your Team.
- **More** Your account, position transmission and settings.

:::

Alert responders see a fifth tab, **Alerts** ([details](/securite/alertes)).

:::reperes[The status banner]

- **A single banner** Above the tabs, most serious first: **Location denied**, **Asset
  unavailable**, then **Operation closed**.
- **Its action** **Allow** or **Resume**, on the banner itself.
- **On Me** No **Asset unavailable** banner: **Resume** is on your Asset's card.
- **Several at once** The banner shows **+1** (or more), and **View** expands them.

:::

On Android, the Back button or gesture first closes whatever is open: a help bubble, a sheet, a
menu, the map search or an alert's details. Otherwise, it goes back to the previous tab.

On the first tab, Back asks **Leave the Operation?** Until you confirm, tracking continues and
your Asset keeps its status.

## Map {#carte}

The map fills the whole screen: your position, your teammates' positions, POIs, Zones and your
destinations.

[The Field App Map: the Operation name and SOS at the top, map display and search on the left, POIs, Zones and Assets on the IGN Plan basemap](/img/captures/en/terrain/carte.webp "© IGN")

:::reperes[Where the buttons are]

- **At the top** The Operation name on the left, the **SOS** on the right.
- **Below, on the left** **Map display**, then the **magnifying glass**, which opens search (a
  place, an Asset, a POI).
- **At the bottom** **Add a POI**, **Go solo** and **Center on my location**.
- **Bottom left** The scale bar, which gives the distance at the current zoom.

:::

### Change the basemap {#changer-le-fond-de-carte}

1. **Tap Map display.**\
   A sheet opens at the bottom of the screen.
2. **Tap one of the 8 basemaps.**\
   **Streets**, **Minimal**, **Dark**, **Satellite**, **Topo**, **IGN Plan**, **IGN Ortho** or
   **Humanitarian**.

[The Field App basemaps, from street map to satellite](/videos/app-terrain/carte-et-fonds.mp4)

The chosen basemap carries a check mark and applies right away. The phone keeps it, even after a
restart. Until a basemap is chosen, the map uses **Minimal** in the light theme and **Dark** in
the dark theme.

The sheet also has two switches, **Asset names** and **POI names**, and the
[offline map](/carte/hors-ligne#côté-terrain).

Without a network, a single basemap stays available: the offline map's, or failing that the one
already shown. The others are greyed out.

### Search for a place, an Asset or a POI {#chercher-un-lieu-un-moyen-ou-un-poi}

1. **Tap the magnifying glass.**\
   A search field replaces the Operation name. The **SOS** stays next to it.
2. **Type a name.**\
   Matching **Assets and POIs** show right away, then **Places** (addresses, towns).
3. **Tap a result.**\
   An Asset or a POI: its sheet opens and the map centers on it. A place: the map goes there,
   a marker is dropped, with a sheet and **Add a POI here**. The map moves even when it was
   following your position; closing a place's sheet makes it follow you again.

[Searching "citerne": three water tanks under Assets and POIs, with their distance, then two places](/img/captures/en/terrain/recherche.webp)

- **Before you type**, the list shows the **Nearest** Assets and POIs, with their distance.
- **Add a POI here** asks for the Type, then leads to the new POI form, already named and
  placed.
- **Without a network**, Assets and POIs stay searchable, but places do not.
- **Without your position**, the list is sorted by name, without distance.
- **To close**, the back arrow, or Android Back, closes the search and removes the marker.

### Open a sheet {#ouvrir-une-fiche}

Tapping a POI, an Asset or a Zone opens its sheet at the bottom of the screen. The map stays
visible above, and the **SOS** stays usable.

The cross, a swipe down or the Android Back button closes the sheet. An Asset's sheet gives its
status, its distance, the time of its last position and its crew, each with their photo.

On the map, **Link lost** (**Retry**) joins the status banner at the bottom, first in line: at
the top, it would hide the SOS. On the other tabs, it stays at the top of the screen.

### Go further {#aller-plus-loin}

- [SOS](/securite/sos) and [Go solo](/securite/partir-en-solo)
- [Points of interest (POI)](/carte/poi#côté-terrain) and [Zones](/carte/zones#côté-terrain)
- [Send an Asset](/pilotage/envoyer-un-moyen#côté-terrain) for one destination, and
  [Routing and tours](/pilotage/routage#côté-terrain) for several points in a row
- [Offline](/carte/hors-ligne)

## Me {#moi}

At the top, your Asset's card: the icon of its type, ringed in the color of its status, its name,
its type and its Team. With several people on board, a line names the crew, "You and Joël
Grange", with their photos. Below, your status with **Change**, then **Change Asset** when the
Operation allows it. A destination sent by coordination shows under this card.

During a tour, a line under the destination names the next point, "Next: Citerne de Laval", and
how many points come after it. Tap it to open the tour on the map.

**Go solo** is also in your Asset's card, when the Operation allows it.

When your position has not been sent for a minute, an orange line in the same card says so:
**Stale position** or **Waiting to send**, with the time of the last send when it is known. Tap it
to see the transmission details. Nothing shows during a Pause.

When **Unavailable**, the status turns orange, with **Resume**.

- The assignment, **Choose an Asset**, **Create my Asset** and **Change Asset**:
  [Assets and teams](/equipe/moyens-et-equipes#côté-terrain).
- Status and Pause: [Statuses and Pause](/equipe/statuts-et-pause#côté-terrain).

**In the field** lists your Organization's other Assets: **Your team** first, then each Team
under its name, then **No team**. Each row gives the status and the crew. Tap a row to see the
Asset on the map. An Asset without a position shows **No position**.

## Messages {#messages}

Three threads to write to coordination and to your Team, with photos and PDFs. See
[Messages and notifications](/app-terrain/notifications#côté-terrain).

The notification of an urgent message starts with **"Urgent:"**.

Without network, a message waits under **Waiting to send**, then goes out as soon as the network
is back.

[The Coordinator thread: three Sent messages, then "Fallen tree on the trail" Waiting to send](/img/captures/en/terrain/message-en-attente.webp)

A message sent at least 2 minutes after it was written, for lack of network, keeps the time it
was written. Under the bubble: **"17:31 · Written at 14:02"**. Tap the time to see when it was
written and when it was received.

## More {#plus}

:::reperes[From top to bottom]

- **Account** Your photo, your name and your email, then the **Organization**, your **Operation
  role**, the **Server** and the **Language**. The **Server** row only shows when the phone can
  switch servers or isn't on the default one. Tap your name to
  [add or change your photo](#mettre-ou-changer-votre-photo).
- **Position transmission** Whether your position is going out. See
  [Check the transmission](/app-terrain/suivi-position#vérifier-la-transmission).
- **Session** **Pause tracking**, **Leave the Operation** and **Sign out**. See
  [Statuses and Pause](/equipe/statuts-et-pause#sortir-de-lopération).
- **Urgent notifications** Whether urgent messages and Alerts can ring in silent mode.
- **Display** The **Theme**: **System**, **Light** or **Dark**. **System** follows the phone's
  setting. The choice stays after signing out.
- **Help and maintenance** **Help** opens this documentation. **Diagnostics** gives logging,
  log export and versions. **Report a problem** writes to the Faufil team. In a trial Operation,
  **Report abuse** writes to hello@faufil.org, see [Trial
  Operation](/app-terrain/suivi-position#opération-dessai). **Account and data**
  lets you [download your data](#télécharger-mes-données), erase local data or delete your
  account.

:::

[The More tab: Session, Urgent notifications, the Theme on Light, then Help and Diagnostics](/img/captures/en/terrain/theme.webp "On iPhone, the Urgent notifications card says urgent messages and Alerts get through Focus, but stay silent in silent mode.")

The app version is at the very bottom.

[Diagnostics: Diagnostic measures, Now, then the start of Position pipeline](/img/captures/en/terrain/diagnostic.webp)

When the instance records diagnostic measures, **Diagnostics** starts with the
**Diagnostic measures** card: the last send and how many measures wait on the phone. **Now**
gives the network, the battery, the GPS accuracy, the last position sent, the battery saver
and the Solo outing. These measures are recorded only while your position is tracked, and
never include a position. The instance administrator sees them for 30 days. On iPhone, the
network shows without the signal strength.

### Add or change your photo {#mettre-ou-changer-votre-photo}

1. **Tap your name in Account.**
2. **Tap Take a photo or Choose a photo.**
3. **Check the photo in the circle, then tap Save.**\
   Nothing is sent before that.

The photo shows next to your name for the members of your organizations and operations.

To take it off, tap your name then **Remove photo**: your initials come back. This needs a
network. Without one, nothing changes and you can try again later.

### Download my data {#télécharger-mes-données}

1. **Tap Account and data, then Download my data.**\
   The phone's browser opens the Profile page of Faufil Coordination.
2. **Sign in if the page asks.**
3. **Tap Download my data.**\
   The zip lands in the phone's downloads.

[The Account and data sheet: Download my data, Erase local data and Delete my account](/img/captures/en/terrain/telecharger-mes-donnees.webp)

The content of the zip is described in
[Download my data](/app-coordination/connexion#télécharger-mes-données). On a local box, the row
does not show: the phone has no web address to open.

### Report a problem {#envoyer-un-retour-à-léquipe-faufil}

1. **Tap Report a problem.**
2. **Choose the type.**\
   Bug, Idea or Other.
3. **Write your message.**\
   Tick **Attach the diagnostic log** if needed.
4. **Tap Send.**

[Report a problem: the Bug type, the message, Attach the diagnostic log and Send](/img/captures/en/terrain/envoyer-un-retour.webp)

This feedback goes to **the Faufil team**, which publishes the software. A message written in a
thread goes to your Operation's coordination.
