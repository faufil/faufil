---
sidebar_position: 3
title: Administration
icon: building-complex
description: Set up the Organization, its members and its Operations.
share_title: "Administer an Organization"
share_description: "Manage the people, the roles and the Operations of an Organization."
---

# Administration: preparing an Operation

## Organizations {#organisations}

An Organization's page opens on its **Operations**. If you belong to several Organizations, the
top of the menu lets you switch. The list of Organizations shows your role and the activity of
each one.

:::reperes[The Organization menu]

- **People** The Organization's accounts, with their Organization role and the number of the
  Organization's Operations each one takes part in (hover over the number to see their names).
  An Admin changes a person's role or removes them there, and **View** shows them their
  sessions. To invite, see [Invite to the
  Organization](/equipe/inviter#inviter-dans-lorganisation).
- **Operation templates** Asset, POI and Zone types, Asset statuses, reference Layers.
- **Hardware** Beacons (experimental).
- **Organization** **Identity**, **Usage** and **Settings**.

:::

:::reperes[Organization, section by section]

- **Identity** Name, acronym and logo. The acronym shows as long as there is no logo. The name
  and the acronym save when you leave the field or press Enter, the logo as soon as you pick it.
- **Usage** See [below](#consommation).
- **Settings** Three blocks, which every member sees and only an Admin changes:
  - **History** The delay before a closed Operation's history is
    [anonymized](/apres/cloture-et-donnees#conservation-et-anonymisation): 30, 90 or 180 days
    (the default), 1 year, 2 years, or another duration from 1 to 3,650 days.
  - **Estimated position** How long it lasts in the Operations the Organization owns: 5 to 60
    minutes for vehicles (60 by default), 5 to 300 minutes on foot (180 by default). Boats and
    drones follow the vehicles' duration. See [the estimated
    position](/equipe/moyens-et-equipes#voir-la-position-estimée).
  - **Delete** [Deleting the Organization](#supprimer-lorganisation).

:::

### Usage {#consommation}

Reserved to the Organization's Admins. The page only shows numbers, never the name of a person
or a file.

[The Usage page: the space used split between photos, PDFs and layers, then one row per Operation](/img/captures/en/coordination/consommation.webp)

- **At the top**, the space used, split between photos, PDFs and layers, then the number of
  Operations, people and Assets.
- **Below**, one row per Operation the Organization owns, the heaviest first: participants,
  Assets, POIs, Zones, messages, photos, PDFs, layers and space.
- **A shared Operation** counts for its owner, not for the invited Organizations.
- **Not counted**: removed files, archived Assets, POIs and Zones, and the public link's account.

:::reperes[During a trial]

- **50 MB** Space is limited. The page shows the space left and how many photos it still allows
  (0.5 MB per photo).
- **From 80 %** The space left shows in orange, then in red when the space is full.
- **Space full** New files and layers are refused. Text messages, positions and SOS still go
  through.

:::

Outside a trial, there is no limit.

### Delete the Organization {#supprimer-lorganisation}

An Admin deletes the Organization from **Settings**. Its members, templates, settings
and the Operations only it uses are deleted. The confirmation window lists them and asks you
to type the Organization's name.

:::danger
Deletion is refused while an Alert is open or a Solo Outing is in progress on one of its Assets.
:::

In an Operation shared with other Organizations:

- **Its history stays**: positions, assignments, messages and Journal.
- **Its Assets are archived** and show under "Organisation supprimée".
- **Its members' names are removed** from this data, and a temporary Asset becomes "Moyen
  temporaire". The text of messages and Journal entries does not change.
- **If it owned the Operation**, the Operation stays without an owner and its settings become
  read-only.

Its acronym becomes free for a new Organization.

### What's new {#nouveautés}

When the app changes, a "What's new" card appears at the bottom of the Organization menu,
with the first change of the week. **See all …** opens the list, week by week, and a link to
the full release notes. The cross closes the card. It comes back when a new week brings
changes, and does not show inside an Operation.

The **What's new** entry of your account menu reopens the list at any time. A green dot on
your avatar marks a note you have not seen yet. On a self-hosted instance, the list matches
the installed version.

## Operations {#opérations}

The **Operations** page sorts them into three tabs: **Open**, **In preparation** and **Closed**.
The gear on a row opens the Operation's Settings, where you rename and delete it.

[The Operations page: the Open, In preparation and Closed tabs, one row per Operation with its gear](/img/captures/en/coordination/liste-des-operations.webp)

1. **Create an Operation** with **Create an operation**.
2. **Set its period**, and attach it to the Organization.

Use a **training Operation** to test without consequences.

## Assets and teams {#moyens-et-équipes}

Create the Assets and the Teams, then assign people to them: see
[Assets and teams](/equipe/moyens-et-equipes). The Organization's beacon fleet is described in
[Meshtastic beacons](/app-coordination/balises).

## Organization catalogs (templates) {#catalogues-dorganisation-modèles}

An Organization maintains **templates**, copied into each new Operation. Each catalog has its
page under **Operation templates**, in the Organization menu. At the top of each page, a banner
says so, with a link to the open Operations.

:::reperes

- **Asset statuses** See [Statuses and pause](/equipe/statuts-et-pause#activer).
- **Asset, POI and Zone types** One list per catalog, reordered with the handle. A row's **⋯**
  menu offers **Edit** and **Delete**. Settings specific to POI and Zone Types are in
  [POI](/carte/poi#activer) and [Zones](/carte/zones#activer).
- **Add from an activity** Next to **Create a type**, on the three types pages: choose an
  activity, then tick its POI, Zone and Asset types. They are added at the end of the list. A
  type whose name is already in the list is greyed out. Operations already created don't change.

:::

The icon of an Asset or POI type is chosen from icons sorted by theme (Rescue, Vehicles,
Nautical, Air…). The field at the top searches by name or synonym: "buoy", "4x4", "zodiac" or
"truck" is enough, with or without accents. An icon's name shows on hover. With the keyboard,
the arrows move from one icon to the next, Enter picks, Escape closes.

When an Operation is created, these templates are **copied** into it. Changing them afterwards
does not affect Operations already created. Two copies can then be made on demand, with no link
between the copy and the original:

:::reperes

- **Use a template** At the top of each types page of an Operation: tick the templates created
  after it, they are added at the end of the list. A template whose name already exists in the
  Operation is marked "already present".
- **Save as template** In the **⋯** menu of one of the Operation's types: the type becomes a new
  Organization template. Reserved to the Organization **Admin**.

:::

## Reference Layers {#calques-de-référence}

See [Layers and imports](/carte/calques#activer).

## An Operation's Settings {#les-paramètres-dune-opération}

The **Settings** tab opens on the **Overview**. The **To set up** block lists what is still
missing: no Assets, no participants invited, no perimeter, SOS off, no alert responders, only one
Admin. Each line has a button to the section where you set it, and goes away once that point is
set. An Agent doesn't count as a second Admin. When everything is set, the block goes away. It
doesn't show on a closed Operation, nor for a Member or an Observer.

The cards below summarize each section and open it with a click. The Area and routes card gives
the size of the perimeter. The menu entries and the cards are links: a middle click opens the
section in a new tab.

[The Settings Overview: the sections menu on the left, the To set up block and one card per section](/img/captures/en/coordination/parametres.webp)

:::reperes[The sections menu, by group]

- **Operation** General, Area and routes.
- **People** Participants, Assets and teams.
- **Field** Permissions, SOS and solo.
- **Types** Asset types, POI types, Zone types.
- **Exercise** Fake assets, on a training Operation.

:::

:::reperes[What each section sets]

- **General** The name, saved when you leave the field, the type (set at creation) and the
  **progress** in three steps (Preparing, Open, Closed). The button under the steps moves to the next one after
  confirmation, and reopens a closed Operation. Deletion is at the bottom of the page.
- **Area and routes** The Perimeter, the covered area that prepares the offline map (see
  [Offline](/carte/hors-ligne)), and the distance kept from dangerous POIs, **Avoid dangerous POI** (see
  [POI](/carte/poi#activer)).
- **Permissions** One switch per action the field can take without going through Coordination:
  change Asset, reply to messages, create POIs, choose their POI, reorder their round, move on
  to the next POI automatically. The **?** on each row says what the action allows. A change is
  saved at once, and **Saved** shows next to it. A preview shows what the crew sees in the Field
  App.
- **SOS and solo** See [below](#sos-sortie-en-solo-et-responsables-dalerte).
- **Asset, POI and Zone types** One list per catalog, reordered with the handle. A POI type is
  edited in the panel to the right of the list. The others are edited from the **⋯** menu on
  their row.
- **Fake assets** On a training operation, creates Assets that each have a fake tracker,
  scattered in a circle. The center is placed on the map, with a click or by dragging the pin.
  It starts in the middle of the Perimeter, or of the POIs when there is no Perimeter. These
  Assets move on the map while the API's `fake:positions` program runs on the server.

:::

On a phone, Settings opens on the list of sections, under the **To set up** block. A section
opens full screen, and the arrow at the top goes back to the list. The three catalogs share the
**Types** line: buttons at the top of the page switch between them. Tables become lists, with the
name, a line of details and the **⋯** menu of each item. To reorder a type, that menu offers
**Move up** and **Move down**. The Perimeter is moved and resized with a finger, or typed in
through **Coordinates**.

Layers and imports are managed in the **Layers** tab, and imported batches are in the **Points
of interest** tab.

## Bring in participants {#faire-venir-des-participants}

QR code, e-mail or direct add: see [Invite](/equipe/inviter). What each role allows: see
[Roles](/concepts/roles-visibilite).

## Agents {#agents}

An **Agent** is an account that is not a person: an MCP client connects to it with a key to
read and act in Faufil, with the roles it is given. Creating it, its key and bringing it into an
Organization are in [Agents](/app-coordination/agents).

## SOS, Solo Outing and Alert Responders {#sos-sortie-en-solo-et-responsables-dalerte}

In **Settings › SOS and solo**, an Admin sets the SOS button, the Solo Outing and the low
battery threshold. An Admin or an Editor picks the Alert Responders. The details are on the pages
[SOS](/securite/sos), [Go out solo](/securite/partir-en-solo) and
[Alerts and responders](/securite/alertes).
