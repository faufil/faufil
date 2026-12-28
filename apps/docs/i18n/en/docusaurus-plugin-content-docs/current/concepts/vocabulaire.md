---
sidebar_position: 1
title: Faufil vocabulary
icon: book-open
description: Faufil's words, and what they mean.
share_description: "Organization, Operation, Asset, Team, Dispatch: the words used in Faufil and what they mean."
---

# Faufil vocabulary

The words used in Faufil and in this documentation.

## Organization {#organisation}

The group you belong to: association, unit, company… It brings together users, assets and
teams. The same person can be in **several organizations**, with a different role in each.

An organization has a **tier**: free, paid or **trial**. An organization on trial has one
operation at a time, which closes by itself 24 hours after it opens. See
[Closing and data](/apres/cloture-et-donnees#fin-dune-opération-dessai).

## Operation {#opération}

A time-bound **deployment**: the frame in which positions are tracked and people communicate.

An operation is created by one organization, called the **owner**, and can bring together
**several organizations**. **Training operations** are for practising without consequences.

## User {#utilisateur}

Your account, identified by your **e-mail** and unique in Faufil. In an operation, you are
assigned to **one asset at a time**.

## Asset {#moyen}

What is **tracked on the map**: a vehicle, a drone, a pair on foot, a fixed post…

An asset is created for an operation and belongs to an organization. It carries a **crew** of 0
to several people. Its position combines that of all its sensors (see *Tracker*).

## Asset status {#statut-de-moyen}

Where an asset stands in the mission. Five statuses, whose label and color the organization
chooses:

:::reperes

- **Available** Free, can receive a mission.
- **En route** Target assigned, heading there.
- **Active** Arrived, or in action.
- **Unavailable** On pause, position not transmitted.
- **Out of service** Unusable: breakdown, crew unavailable.

:::

The first three follow one another **automatically** with the mission. The last two are
**manual** and take the asset out of missions.

## Team {#équipe}

A grouping of assets **for display**, and for sending an order to the whole group at once. It
grants no particular rights.

## Tracker {#tracker}

The **source** of a position. Three families:

:::reperes

- **The phone** Of a crew member, with the Field App.
- **A beacon** Belonging to the organization, placed on an asset: a **Meshtastic** device (LoRa
  radio) or a GPS beacon. See **[Beacons](/app-coordination/balises)**.
- **A simulated source** Reserved for training.

:::

## Point of interest (POI) {#point-dintérêt-poi}

A **point** placed on the map: first-aid post, hazard… It has a **type**, with an icon and a
color, and can be marked **dangerous**. Placed by Coordination, or by the field if the
operation allows it. See [Points of interest (POI)](/carte/poi).

## Zone {#zone}

A **polygon** on the map (POIs, by contrast, are points). A zone can be *Restricted*, avoided by
routes, or *Information*. See [Zones](/carte/zones).

## Dispatch {#dispatch}

Sending an asset to a **destination**: a POI, or another moving asset.

A route is computed. Acknowledgment happens **automatically** as soon as the crew sees the
destination, and arrival is detected within 50 m. See [Send an Asset](/pilotage/envoyer-un-moyen).

## Message {#message}

A text addressed to a **party** in the operation: everyone, an organization, a team or an
asset. Each party has its own **thread**. The open thread is the target, with no separate
recipient to choose.

A message can be marked **urgent**. "Reply" quotes the original message without changing its
target.

Coordination sees every thread in its scope and knows, asset by asset, who has read an outgoing
message. The field only writes in its own asset's thread, its team's thread, and "Everyone".

## History and replay {#historique-et-rejeu}

Faufil keeps a record of positions and assignments. You can then **replay** an operation, see
[Replay](/app-coordination/apres-operation). Positions are **anonymized** automatically after a
set time, see [Closing and data](/apres/cloture-et-donnees).

## Journal {#journal}

The **unchangeable** record of an operation's events, the reference for the debriefing. See
[Journal and export](/apres/journal-et-export).

## Roles {#rôles}

Each person has an **organization role** in each organization, and an **operation role**
(Admin, Editor, Member, Actor, Observer) in each operation they are part of. The two are
independent.

The **instance manager** runs the platform itself, outside any organization. Who can do what:
**[Roles](/concepts/roles-visibilite)**.
