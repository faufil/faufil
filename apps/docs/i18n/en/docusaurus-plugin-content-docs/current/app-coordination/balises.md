---
sidebar_position: 4
title: Meshtastic beacons
icon: radio
description: Track a Meshtastic beacon without a phone.
share_description: "Track an Asset with one of the Organization's Meshtastic beacons. The screen is hidden by default."
---

# Meshtastic beacons (Organization trackers)

:::caution Work in progress
This screen is currently **hidden by default** in the navigation: it is work in progress, not
yet offered to all Organizations. If you need it, ask your Faufil contact to turn it on for
your account.
:::

A **beacon** is a durable hardware tracker, **owned by the Organization**, not by a person.
Today, it is a **Meshtastic** device (LoRa radio).

It goes on or in an Asset and feeds its position on the map, like a team member's phone, but
attached **directly to the Asset**. See the concept in the [vocabulary](/concepts/vocabulaire)
(*Tracker*).

## The "My beacons" registry {#le-registre--mes-balises-}

In the Organization menu, **Hardware › Beacons**. An Organization **Admin** or **Editor**
manages the fleet there.

[The Beacons page: three beacons with their node id, last reception, battery and an Active, Delayed or Lost status](/img/captures/en/coordination/balises.webp "In the menu, Beacons carries the Experimental tag: only experimental accounts see it.")

1. **Register a beacon.**\
   **Register a beacon**, then the **Name**, the **Node id** (Meshtastic `nodeId`) and the
   **Mode**: **Private (encrypted)** or **Public (unencrypted)**.
2. **Link it to an Asset.**\
   **Assignments**, then **Link**: pick an Operation of the Organization, then an Asset.
3. **Unlink it at the end.**\
   **Unlink** ends the current assignment.

:::reperes[On each beacon]

- **The status** See [below](#statut-et-fraîcheur-dune-balise).
- **"unencrypted"** A ⚠️ badge when it is in public mode.
- **Its health** The last reception and the **battery** level, or "Never seen".
- **Assignments** The history of its bindings to Assets.

:::

A beacon is bound to an Asset **for the duration of an Operation**, then stays reassignable. Its
assignment history is the sequence of these bindings.

## Status and freshness of a beacon {#statut-et-fraîcheur-dune-balise}

The status is computed on the server from the **last reception**, not from the age of the GPS
fix.

:::reperes

- **🟢 Active** Transmitting normally.
- **⏱️ Delayed** Silent beyond the warning threshold.
- **📵 Lost** Silent for a long time, or never transmitted.
- **🔋 Low battery** Below the battery threshold.

:::

The thresholds (delay, silence, low battery) are set on the server by the instance
administrator.

## Private vs public {#privé-vs-public}

A LoRa beacon does not send its position to the server directly: a **gateway** relays it, and
the server finds the Asset bound to its `nodeId`.

:::reperes

- **Private (recommended)** An **encrypted** channel specific to the Operation. A **receiver
  node plugged in over USB** at the Faufil Coordination workstation decrypts, and Faufil
  Coordination pushes the positions to the API. Works in the cloud **as well as off-grid**.
  Positions do not go through a public broker, which would see their metadata.
- **Public** An **open channel, position in clear text**, received through a public broker
  (`mqtt.meshtastic.org`). Flagged "⚠️ unencrypted". Keep it for a quick start without
  receiver hardware, knowing what it means.

:::

In both cases, the position ends up in the same place: the Asset's position on the map and in
the history.

:::caution Setup and reception: coming soon
**Assisted setup** (a Web Serial wizard that configures the encrypted channel on the beacon) and
the **serial reception bridge** at the Faufil Coordination workstation are **being finalized**,
and not yet connected to the hardware. The **registry above already works**. These flows will
need a **Chromium** browser (Web Serial API). This page will be completed as soon as they are
available.
:::
