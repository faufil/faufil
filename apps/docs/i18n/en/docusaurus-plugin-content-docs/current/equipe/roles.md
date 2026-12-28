---
title: Roles
slug: /concepts/roles-visibilite
sidebar_position: 4
icon: key-round
description: What each person can see and do.
gestes: true
hide_table_of_contents: true
share_title: "Roles and permissions"
share_description: "What each role can see and do, in an Organization and in an Operation."
---

# Roles

## What it's for {#à-quoi-ça-sert}

Roles decide what each person sees and does. There are two independent roles:

:::cartes

- **The Organization role** Your lasting place in an Organization: Admin, Editor or Member.
- **The Operation role** Your function in a given Operation: Admin, Editor, Member, Actor or
  Observer.

:::

The second never follows from the first. Being Admin of your Organization gives no rights over
an Operation: you need an Operation role.

A Member of the Organization can be Admin of an Operation, and an Admin of the Organization only
an Observer of another.

Field nicknames (Coordo, team leader, crew member) refer to these same roles. They are not
extra roles. A Team gives no rights.

## Coordination side {#côté-coordination}

::groupe[In an Operation]

### :icone[key-round] Set the Operation role {#rôle-dopération}

One per person and per Operation: their function in this Operation.

1. Open **Settings › Participants**, **People** tab.
2. On the person's row, open the list in the **Role** column.
3. Choose Admin, Editor, Member, Actor or Observer.

[The People tab of Participants: an Admin, an Editor, then Members with their Asset](/img/captures/en/coordination/participants.webp)

**Example.** Bastien Oller becomes Editor to manage the Assets of their Organization.

Giving the Admin role, or leaving yours, asks for confirmation. **Saved** then shows on the row.

An Operation always keeps at least one Admin. If you are the only one, the other roles and
**Remove** are inactive: first give the Admin role to someone else. An Agent does not count as
an Admin.

An Editor can only change the people of their Organization: on the other rows, the role shows
without a list or a **⋯** menu. A Member sees the roles without being able to change them.

The **Organization** column only shows when the Participants come from several Organizations.

:::details

The Actor has exactly the Member's rights, without access to Faufil Coordination.

| Can… | Admin | Editor | Member, Actor | Observer |
|---|:--:|:--:|:--:|:--:|
| See the map, Assets, positions, POIs and Zones | ✅ | ✅ | ✅ | ✅ |
| Create a POI | ✅ | ✅ | if the Operation allows it | no |
| Create a Zone, draw and import Layers | ✅ | ✅ | no | no |
| Create and manage Assets, Teams and assignments | all Organizations | their Organization | no | no |
| Send an Asset to a POI, prepare Tours | all Assets | all Assets | their own: always remove a stop and move to the next; send, add a stop and reorder if the Operation allows it | no |
| Write a message | all threads | threads of their Organization, never "Everyone" | threads of their Asset, their Team, and "Everyone" | no |
| Read messages | the whole Operation | "Everyone" and the threads of their Organization | their three threads, and messages to their Organization | "Everyone" and the threads of their Organization |
| Change the status of their own Asset | ✅ | ✅ | ✅ | no |
| Send an SOS, go on a solo outing | ✅ | ✅ | ✅ | no |
| Choose the Alert Responders | ✅ | ✅ | no | no |
| See all Alerts | ✅ | ✅ | if Alert Responder | no |
| Write to the Log, export it | ✅ | ✅ | no | no |
| Replay² | ✅ | ✅ | ✅ | no |
| Invite, create a QR code | ✅ | their Organization, never Admin | no | no |
| Change a participant's role | ✅ | their Organization, never an Admin | no | no |
| Edit the Operation: name, progress, Permissions, SOS and solo, deletion | ✅ | no | no | no |
| Create a public link | training only | no | no | no |

² Feature in progress, hidden by default. See [Replay](/app-coordination/apres-operation).

A few details:

- **Operation Admin**: authority over the whole Operation, across all Organizations. The only
  one who can edit the Operation itself.
- **Editor**: an Admin's actions, limited to their own Organization. They still send the Assets
  of every Organization to a POI.
- **Observer**: sees the map and the panels, writes nothing. With no home Organization, an
  Observer only reads the "Everyone" thread.
- **Writing from the field** requires being on board an Asset, and that the Operation allows
  replies from the field (**Settings › Permissions**).

:::

### :icone[log-in] Give yourself a role in an Operation {#se-donner-un-rôle-dans-une-opération}

For an Organization Admin or Editor who is not taking part yet.

1. In the Organization menu, open **Operations**.
2. On the Operation's row, click **Join**.
3. Choose your role. The Operation opens.

[The Organization's Operations page, with the Your role column](/img/captures/en/coordination/liste-des-operations.webp)

**Example.** Claire Vernet, Admin of the Association, joins "Exercice de printemps, Justin" as
Admin.

:::details

An Organization Admin or Editor can give themselves an Operation role: up to Admin if their
Organization owns the Operation, up to Editor if it takes part in it.

The Organization's **Operations** page shows all its Operations to all its Members, but opening
one takes an Operation role. Without one, an Organization Member sees **You are not taking
part** instead of the **Open** button. An Organization Admin or Editor sees **Join**: they pick
their role, then the Operation opens.

:::

### :icone[link] Create a public link {#lien-public}

A read-only link, with no account, to show a training Operation to a visitor.

1. Open **Settings › Participants**, **Invitations and QR codes** tab.
2. Under **Demo links**, click **Create a link** and enter the **Prospect name**.
3. Click **Copy link**, then send it.

[A demo link, Mairie du village, opened 6 times, with Copy link, Rotate secret and Cut off](/img/captures/en/coordination/lien-public.webp)

**Example.** The village town hall gets a link to "Exercice de printemps, Justin".

:::details

Only an Operation Admin can create a public link. It only exists for a training Operation. For
a real Operation, an anonymized view is planned, not yet available. **Cut off** stops the link
at any time. **Rotate secret** replaces the link: the old one stops working at once.

The visitor sees what an Observer from the owner Organization sees: the map, the Assets and
their positions, the POIs, the Zones, the [Layers](/carte/calques) shown by default, the
"Everyone" thread and the owner Organization's threads. They see neither the list of Alerts,
nor the ongoing solo outings, nor the Replay.

[The view from a demo link: the Assets by Team, the map and the Circuits de veille layer, without the Edit button](/img/captures/en/coordination/vue-du-lien-public.webp)

If you are already signed in in the browser:

- you take part in the Operation: the link opens with your account, and you see what your role
  allows, not what the visitor sees;
- you do not take part in it: the link does not open, and the **Open this link in a private
  window** screen appears.

In both cases, open it in a private window to see what the visitor sees.

:::

::groupe[In the Organization]

### :icone[building-complex] Set the Organization role {#rôle-dorganisation}

One per person and per Organization: Admin, Editor or Member.

1. In the Organization menu, open **People**.
2. On the person's row, change their **Role**.

[The Organization menu: your role under its name, and the People entry](/img/captures/en/coordination/liste-des-operations.webp)

**Example.** Simon Roche becomes Editor of the Association to create the summer Operations.

:::details

| Can… | Admin | Editor | Member |
|---|:--:|:--:|:--:|
| See the Organization, its Operations, its catalogs and its beacons | ✅ | ✅ | ✅ |
| Create an Operation | ✅ | ✅ | no |
| Invite into the Organization | ✅ | ✅, never an Admin | no |
| Change a person's role, remove them | ✅ | no | no |
| Edit the name, acronym, logo, types and statuses | ✅ | ✅ | no |
| Manage the beacon registry¹ | ✅ | ✅ | read only |
| Manage reference layers | ✅ | no | no |
| Set data retention, delete the Organization | ✅ | no | no |
| Add an agent | ✅ | no | no |

An Organization always keeps at least one Admin: the last one can be neither demoted nor
removed.

¹ Feature in progress, hidden by default. See [Meshtastic beacons](/app-coordination/balises).

:::

### :icone[server] Administer the instance :pastille[Auto-hébergement] {#gestionnaire-dinstance}

For the Instance Manager only, a platform role separate from the other two.

1. Open your account menu.
2. Choose **Administration**.

[The Overview of the instance administration](/img/captures/en/coordination/instance-vue-d-ensemble.webp)

**Example.** The Instance Manager of the association's server sees who sent feedback.

:::details

This role opens the instance administration: accounts, Organizations, user feedback, agents. It
reads across all Organizations, but only acts in an Operation with an Operation role. An
Organization Admin is not an Instance Manager, unless granted separately. See [Instance
administration](/app-coordination/administration-instance).

:::

## Field side {#côté-terrain}

### :icone[user] See your role {#voir-son-rôle}

Your Operation role shows in the **More** tab.

1. Tap the **More** tab.
2. Read the **Operation role** line of the **Account** card.

[The Account card of the More tab: Nina Sabatier, Operation role Member](/img/captures/en/terrain/photo-de-profil.webp)

**Example.** Nina Sabatier is a Member of "Veille du massif, Glandasse".

:::details

The Field App opens with every role. An **Actor** only uses the Field App: it is the role for
one-off reinforcements who join by QR code, see [Invite](/equipe/inviter). They keep this role
until an Admin or an Editor changes it.

In **Messages**, a Member or an Actor has three tabs: **Coordinator** (their Asset's thread),
**My Team** and **Everyone**. Messages sent to their Organization appear in **Everyone**,
marked with the Organization's name.

:::

## Limits and common problems {#limites-et-problèmes-fréquents}

- **No invisible mode.** No setting hides your position from other participants. Only Pause
  cuts it off, see [Statuses and pause](/equipe/statuts-et-pause).
- **An Actor can still open Faufil Coordination.** That happens if, elsewhere, they are Admin,
  Editor, Member or Observer of an Operation, Admin or Editor of an Organization, or Instance
  Manager. Access is decided per account, not per Operation.
- **Being a Member of an Organization does not open Faufil Coordination.** One of the roles listed just
  above is needed.
- **Scanning a QR code replaces your role.** Even with a lower one.
- **An Editor cannot change the Permissions.** In the **Settings**, they see these settings but
  cannot edit them: a banner says "Read-only".
- **No impersonation.** An Instance Manager cannot see the app as another user.
