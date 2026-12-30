---
title: Closing and data
sidebar_position: 2
app: true
icon: archive
description: What stops and what is kept.
share_title: "Close an Operation"
share_description: "What closing stops, what stays readable and how long the data is kept."
gestes: true
hide_table_of_contents: true
---

# Closing and data

## What it's for {#à-quoi-ça-sert}

:::cartes

- **Preparation** The Operation is being prepared: Assets, POIs, invitations. Faufil keeps no
  position from the field. The Coordination can place an Asset by hand.
- **Open** The field sends its positions. Only those taken after the opening are kept.
- **Closed** Position tracking in the field stops. The map, the
  [Journal](/apres/journal-et-export), the messages and [Replay](/app-coordination/apres-operation)
  stay readable.

:::

After closing, positions stay tied to names for a retention period, then Faufil anonymizes them
on its own.

## Turn it on {#activer}

Only an Operation Admin closes, reopens or deletes an Operation.

In the Operation **Settings**, an Admin changes **General**, **Area and routes**,
**Permissions** and **SOS and solo**. An Admin or an Editor changes **Assets and teams**, the
Types and the Alert responders in **SOS and solo**.

Everyone else reads the values, with no field, under a line that says who changes them, for
example "Read-only. Only Admins and Editors change these settings."

The retention period is set in the Organization menu, **Settings**, row **Anonymize after
closing**: 30, 90 or 180 days, 1 year, 2 years, or **Other duration**, from 1 to 3,650 days. By
default, 180 days.

Only the Organization Admin can change it, and it only applies to the Operations the
Organization owns.

A longer period is saved at once. A shorter one asks for confirmation first, with the number of
closed Operations that will be anonymized the following night. **Keep** changes nothing.

### Retention and anonymization {#conservation-et-anonymisation}

Every night, Faufil anonymizes the Operations closed for longer than the retention period:

- positions and assignment history lose the person's name. The Asset, its Team and the
  positions remain;
- messages lose their author, shown as "Name removed". The text, the thread and the author's
  Asset remain. Read receipts are deleted, and no message becomes unread again;
- Alerts and solo outings lose the people: the one concerned, and the ones who took charge,
  lifted or ended them. The cause, the times and the position remain;
- automatic Journal entries lose their author. In their text, the name and e-mail of the
  participants become "Nom retiré";
- a temporary Asset, created under the person's name, becomes "Moyen temporaire 1",
  "Moyen temporaire 2", and so on;
- photos and PDFs in Messages are removed, and the file leaves the server within the hour.

What stays tied to names: manual Journal entries, which keep their author forever, and a name
typed in the text of a message. An old name, since changed in the profile, can stay in the
Journal.

## Coordination side {#côté-coordination}

::groupe[End]

### :icone[archive] Close {#clôturer}

Closing stops position tracking in the field, SOS and tours. Only an Admin of the Operation
closes it: an Editor reads the status in the header and the **Progress** card, with no button.

1. In the Operation header, click the status, then **Close the Operation**. Or, in **Settings ›
   General**, **Progress** card, click **Close the operation**.
2. The window names the Assets on a Solo Outing and the Alerts still open. Confirm with
   **Close**.

[The Close the Operation? window with the Solo Outings that closing will end, Cancel and Close](/img/captures/en/coordination/cloturer.webp)

**Example.** On the evening of October 24, the Veille d'automne goes to **Closed**. The Journal
records the change, with your name.

:::details

#### What stops {#ce-qui-sarrête}

- **Positions.** The server rejects any position captured after closing. A position captured
  before, but received after (a phone that stayed without a network), is kept.
- **SOS and Solo Outing.** The **SOS** button and **Go solo** disappear from the field, and the
  server refuses to open either.
- **Ongoing Solo Outings.** They end, and the Journal records it. Their doubt Alerts are closed;
  a SOS stays open. The phone shows "Outing ended: the Operation is closed" and its reminders
  stop. An automatic closure does the same, and reopening the Operation does not restart the
  Outing.
- **Tours.** Their points are removed, and the routing tab disappears.
- **The Perimeter** can no longer be changed.
- **The Settings** become read-only for everyone. A line at the top says "Operation closed on …
  Settings are read-only."
- **Links.** A participation link no longer lets anyone in. The public link shows "This
  Operation has ended".

#### What still works {#ce-qui-reste-possible}

Closing does not block the rest: writing messages, creating or editing POIs and Zones, inviting,
writing to the Journal and exporting it, taking charge of or closing an Alert that is already
open. In the Settings, the same roles can still reopen, export, delete, change a role, and add or
remove a Participant.

:::

### :icone[rotate-ccw-clock] Reopen {#rouvrir}

The server accepts positions again, with nothing else to do.

1. At the top of the **Settings**, on the "Operation closed on …" line, click **Reopen the
   Operation**.
2. Confirm with **Reopen**. The settings can be changed again, without reloading the page.

[The Settings of a closed Operation: the "Operation closed on …" line, with Reopen the Operation](/img/captures/en/coordination/operation-cloturee.webp)

**Example.** The Veille d'automne, closed on October 24, is reopened for one last patrol.

:::details

Tours removed at closing do not come back. Reopening resets the retention period: it starts again
from the next closing.

:::

### :icone[triangle-alert] Delete the Operation {#supprimer-lopération}

Deleting erases the Operation and everything in it, Journal included, with no way back and without
leaving a trace.

1. Export what you need to keep: the Journal, see
   [Export the Journal](/apres/journal-et-export#exporter), and the data, see
   [Export the Operation's data](/apres/journal-et-export#exporter-les-donnees).
2. In **Settings › General**, on the **Delete the operation** line, click **Delete…**. The
   window lists what will be erased: the Assets and their tracks, the POIs, Zones and layers,
   the messages and their attachments, the Journal.
3. To export at this point, click **Export before deleting**. **Cancel** brings you back to the
   deletion.
4. Type the Operation's name, then click **Delete permanently**. The button stays inactive
   while the typed name differs.

[The Export the data window, to open before deleting: tracks, POIs, Zones, positions, Assignments and Dispatches](/img/captures/en/coordination/exporter-l-operation.webp)

**Example.** An Operation created for a training run, with nothing to keep, is deleted.

:::details

The data zip holds the tracks, POIs, Zones, positions, Assignments and Dispatches. Messages,
statuses and the Journal are in the Journal export.

:::

::groupe[Trial Operation]

### :icone[timer] Follow the end of a trial {#fin-dune-opération-dessai}

A trial Operation closes on its own 24 hours after it first opens.

1. Read the scheduled end and the time left in the header.
2. In the last hour, tell your team and export with **Export the data**.

[The header of a trial Operation: the Trial tag, and "Ends tomorrow at 3:03 PM, 21 h 13 min left"](/img/captures/en/coordination/essai-24h.webp)

**Example.** "Ends tomorrow at 3:03 PM, 21 h 13 min left" next to the **Open** status.

:::details

An Organization on trial has one Operation at a time, with 25 participants at most, not counting
Observers. The header shows a **Trial** tag next to the Organization's name.

The **Open the Operation?** window gives the end time, and three lines to check the preparation:
the number of Assets, the people who joined out of those invited, and whether the offline map area
is set. They do not block the opening.

[The orange last-hour banner: "Automatic closure at 6:39 PM", with Export the data](/img/captures/en/coordination/essai-derniere-heure.webp)

In the last hour, the header text turns orange and a banner appears under it: "Automatic closure
at 14:30. Tell your team: positions will no longer be received." An Admin or an Editor finds
**Export the data** there, which opens the same window as **Settings › General**.

At the scheduled time, closing works like a manual closing, at most 5 minutes later. The open
screen switches to the closed state without reloading the page, and the banner says "The
Operation is closed. You can review it, or create another one." **What's next** leads to the
Organization's Operations page. A closed trial Operation cannot be reopened.

While an Operation is open or in preparation, **Create an operation** opens a window that
explains why. An Admin of the Operation closes the open one there, or deletes the one in
preparation, then creates the next. The Organization creates as many as it wants, one after the
other.

The trial Organization is deleted 180 days after its last closing, unless an Instance Manager
changes its tier.

:::

## Field side {#côté-terrain}

At closing, the phone stops tracking and its mission notification. The status banner shows
**Operation closed**, "Tracking stopped".

The app stays in the Operation: the map, **Me** and **Messages** stay open, and you can still
write or place a POI if the Operation allows it.

**Leave the Operation**, in the **More** tab, takes you out. A closed Operation then no longer
appears in the list of Operations.

## Without a network {#sans-réseau}

- **A phone without a network at the moment of closing keeps capturing positions.** When the
  network comes back, the server keeps the ones from before closing and rejects the others.

## Limits and common problems {#limites-et-problèmes-fréquents}

- **The phone does not learn about the closing right away.** It sees it at its next update of
  the Operation, for example when the app comes back to the foreground. Positions after closing
  are rejected in any case.
- **Tracking does not always resume on its own after a reopening.** If the Asset no longer moves
  on the map, ask the field to reopen the app, or to join the Operation again.
- **A Solo Outing in progress at closing no longer triggers an Alert.** No missed check-in, no
  signal lost.
- **The automatic closing of a trial Operation does not remove tour points.** And its entry is
  missing from the Journal panel (it is in the export).
- **A trial Operation still in Preparation has no scheduled end.** It does not close on its own.
