---
sidebar_position: 6
title: Administer
icon: wrench
description: "Run the instance day to day."
share_title: "Administer your instance"
share_description: "Run a Faufil instance day to day: server commands, Organizations, accounts and machine monitoring."
pastilles: [Auto-hébergement]
---

# Administer your instance

## Server commands {#les-commandes-du-serveur}

| Command | Effect |
|---|---|
| `./deploy/faufil status` | State of each service and the Faufil Coordination address |
| `./deploy/faufil logs [service]` | Logs, for example `logs api` |
| `./deploy/faufil stop` / `start` | Stop, start |
| `./deploy/faufil update` | [Update](/auto-hebergement/mise-a-jour) |
| `./deploy/faufil backup` / `restore` | [Back up and restore](/auto-hebergement/sauvegardes) |

## Instance administration {#ladministration-dinstance}

The account created at installation is an **Instance Manager**. It finds **Instance
administration** in Faufil Coordination (`/instance-admin`). Other accounts don't see it.

An Instance Manager **sees** every Organization, but can only **act** in an Operation
when holding a role there. Every lookup of a named person (user profile, Journal,
device diagnostics) is written to the **Instance Audit Log**, which is never erased.

The Overview is the home page, with the **To handle** panel. The menu on the left puts the
other pages into four groups:

- **Accounts**: Organizations, Invitations and Users.
- **Activity**: Operations, Field (freshness of trackers and phones), Feedback sent from the
  apps, Actions and the Instance Audit Log.
- **External access**: Agents, Applications and API keys.
- **Server**: **Health** shows the machine and what Faufil itself uses, from 1 hour to 1 year.
  **Data** purges the whole instance's position history, in one go.

Each page is described in [Instance administration](/app-coordination/administration-instance).

## Organizations and accounts {#organisations-et-comptes}

- On your instance, anyone signed in can **create an Organization**.
- To have an Organization created by someone who has no account yet, click
  **Invite an Organization** on the **Organizations** or **Invitations** page: the person creates their account
  and Organization, and becomes its Admin.
- There is no public sign-up: every account comes from an invitation.
- To give the Instance Manager role to someone else: **Users** page, the account's **⋯** menu,
  **Make Instance Manager**. Keep at least two, so you don't lose access if an account goes
  away.

## Monitor the machine {#surveiller-la-machine}

The **Health** page works right after installation. Thresholds crossed (disk 85 %,
memory 85 %, CPU 85 %) show up in **To handle**.

To be warned without looking at the screen, install
[Uptime Kuma](https://github.com/louislam/uptime-kuma) on **another machine** (a
watcher on the watched machine goes down with it). Create one `Push` monitor for each check
(real time, disk, capacity, CPU, network, backup), then copy their addresses into the
`UPTIME_PUSH_*` variables of `deploy/.env`. The
`supervision-heartbeat` scheduled task calls them every 5 minutes while all is well,
and the backup calls its own after each successful backup. When they stop hearing from
them, Uptime Kuma warns you.

If the server's disks are mirrored (`mdadm` software RAID), also create a monitor for the
mirror and set `UPTIME_PUSH_RAID`. Uptime Kuma warns you when a disk is missing or has
failed, and while the mirror rebuilds. Without this variable, the check is skipped.

To show the network as a percentage, set your line's bandwidth in
`FAUFIL_NETWORK_CAPACITY_MBPS`.

## Scheduled tasks {#tâches-planifiées}

The `scheduler` service runs them on its own, in UTC:

| Task | When | Effect |
|---|---|---|
| Backup (`backup` service) | 03:00 | See [Backups](/auto-hebergement/sauvegardes) |
| `capture-instance-stats-snapshot` | Every hour | Counters for the Overview charts |
| `purge-device-debug-logs` | 04:00 | Deletes phone diagnostic logs older than 30 days |
| `purge-expired-contact-data` | 04:30 | Deletes feedback and finished trial invites older than 180 days |
| `sweep-operation-history-retention` | 05:00 | Anonymizes the history of closed Operations past the retention period |
| `purge-session-tombstones` | 05:30 | Cleans up traces of revoked sessions |
| `purge-expired-sessions` | 05:45 | Deletes expired sessions |
| `sweep-operations-planned-end` | Every 5 minutes | Handles Operations that reached their planned end |
| `supervision-heartbeat` | Every 5 minutes | Only when `UPTIME_PUSH_*` is set |

A failed task is written to `./deploy/faufil logs scheduler`, a failed backup to
`./deploy/faufil logs backup`.
