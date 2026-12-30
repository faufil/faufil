---
sidebar_position: 8
title: Instance administration
icon: server
description: Manage the server and its Organizations.
pastilles: [Auto-hébergement]
share_description: "Run a Faufil instance: its Organizations, its accounts, the devices in the field, user feedback and the server."
---

# Instance administration

The Instance administration is for running the instance itself: Organizations, accounts, phones
and trackers in the field, user feedback and the server.

[The Instance administration Overview: the menu, the To address block, four figures and the open Operations](/img/captures/en/coordination/instance-vue-d-ensemble.webp)

## Who can open it {#qui-y-a-accès}

Only an **Instance Manager** sees it, through the **Administration** entry of their account menu.

:::reperes

- **A separate role** It is separate from Organization and Operation roles. An Organization
  Admin has no access, and an Agent can never be an Instance Manager.
- **The first Manager** On a self-hosted instance, the account created at first start. Others
  are named from **Users**, in an account's ⋯ menu.
- **Read, not act** An Instance Manager reads the data of every Organization, but only acts in
  an Operation if they have an Operation Role there.

:::

Some reads that name people are written to the **Instance audit log**, which is never erased:
opening a user record, an Operation's Journal, Actions, a tracker's raw frames and its diagnostic
log. If that write fails, the page does not show.

The menu on the left groups the pages under the Overview in four groups: Accounts, Activity,
External access and Server. Some entries give a count, and the **Feedback** one is orange while
feedback waits to be sorted. On a phone, the menu opens with **Open the menu**.

## Overview {#vue-densemble}

The home page refreshes every 30 seconds.

:::reperes

- **To address** Trackers without a position on open Operations, expired Organization invites
  with no answer, untriaged feedback, Organizations with no Operation for 14 days, accounts with
  no session for more than 15 days, and a server close to its limits. Each line gives the count
  first, then a button to the page where you act.
- **Reissue** Opens a new invite already filled in. Nothing is sent before you confirm.
- **Four figures** Organizations, users, open Operations and up-to-date Assets, with the
  current number.
- **Open Operations** The six with the most recent activity, with the same columns as the Operations
  page. **All Operations** opens the full list. Each Organization's state is read in
  Organizations.

:::

## Accounts {#comptes}

### Organizations and Invitations {#organisations-et-invitations}

**Invite an Organization**, at the top of both pages, opens the invitation window.

:::reperes

- **Organizations** One line per Organization: its logo, its name and tag, its state, its
  Tier, its members (three photos and their number), its Operations, the space it uses and its
  last activity. The state is written in words next to a colored dot ("Never used", "Assets
  without a position", "Dormant"…), and its rule shows on hover. The search covers the name and
  the tag, the chips filter by Tier, and the **Follow up first** sort, chosen by default, puts
  red Organizations first. The name opens the record, as does **Open record** in the ⋯ menu.
- **An Organization's record** At the top, its logo, its Tier, its state and one line with its
  members, its Operations and its last activity. On the left, the Operations it owns, with
  their participants and their up-to-date Assets, then its members with their role and last
  session. On the right, the space it uses (files and layers, participants, Assets and
  messages, as numbers only), then its tag, its creation date and who invited it. It cannot
  suspend or delete an Organization.
- **Change Tier** On the record: Trial, Free or Paid. A closed Trial Organization shows its
  planned deletion date, and moving it out of Trial cancels that deletion. The change is written
  to the Instance audit log.
- **Invitations** An invitation is a single-use link that creates an Organization. The person
  who opens it becomes its Admin. The list shows the recipient, the Tier, the status, the expiry
  date and who created the invitation, with a chip per status. A used invitation shows the logo
  and name of the Organization it created. **Invite an Organization** asks for the email, the
  Tier and how long it stays valid (7, 14 or 30 days, 14 by default), and can email the link.
  **Resend**, on an expired invitation, opens the same window already filled with the email and
  the Tier: nothing is sent until you confirm. The ⋯ menu of a pending invitation offers **Copy
  link** and **Revoke**. A revoked invitation cannot be reactivated.

:::

### Users {#utilisateurs}

The list shows every account of the instance, with a search by name or email. Each row gives the
account's number of Organizations and its last session. A pill marks an Instance Manager, an
Agent or an unverified email.

The filters above the list each give their count:

- **Instance Managers** The accounts with that role.
- **Away for 15 days** Accounts with a verified email and no session for 15 days. The Overview's
  item to handle opens this filter.
- **Agents** The accounts an MCP client uses.

An account's **record** shows its Organizations and its Operations with its role in each, and its
devices (model, system, app version). Opening a record is written to the Instance audit log. No
page edits or deletes an account.

**Make Instance Manager**, in an account's ⋯ menu or at the top of its record, gives the role
after a confirmation. **Remove Instance Manager** takes it back: the person keeps their account
and Operations. The last Instance Manager cannot be removed, and an Agent cannot be named.

## Activity {#activité}

### Operations {#opérations}

Every Operation of the instance, with a search by name, a filter by Organization and a chip per
status with its count. The page opens on the open Operations. **Show more** loads the rest.

Each row shows the owning Organization with its logo, three participants and their number, and
the **Up-to-date Assets**: those that sent a position less than 2 minutes ago, out of the
Operation's Assets. The bar is green from half, orange below. An Operation that is not open shows
"not applicable". A Training Operation carries a label. The name, or **Open record** in the ⋯ menu,
opens an Operation's detail: its Organizations, members and Assets. **View Journal** opens its
full Journal, messages included, whichever Organization wrote each entry.

### Field {#terrain}

At the top, three numbers over 30 days for the Field app: the people who used it (and how many
over 7 days), solo outings and alerts. Training solo outings and alerts are included in the
number, and their share is written below it. Hovering the Alerts title gives their count by cause.
Next to them, **App versions** shows the installed versions as bars, most common first, with the
number of people.

**Trackers in service** lists each tracker and phone assigned to an asset on an open Operation,
grouped by Operation. Each group starts with the Operation's name, which opens its page, the
Organization's logo and name, and how many trackers have no position. The Operations with the
most come first. In a group, each tracker gives its asset, its state (**No position**, **Late** or
**Up to date**, in that order), its last position and the delay between capture and reception. A
group shows five trackers; **Show the … others** shows the rest.

The pills filter by state and give their count. Two lists filter by Organization and by
Operation; filtering on one Operation shows all its trackers. The search finds a tracker by name
or email. If it finds an account with no tracker in service, a line gives the reason (**Observer:
no Asset**, **No Asset assigned**, **Operation in preparation**, **Operation closed** or **No
Operation**) and opens the account's page. This search is not written to the Instance audit log.
**Open details**, in the ⋯ menu, or the tracker's name opens its detail.

A tracker's detail shows its raw frames over a period (1 h, 6 h, 24 h or custom), its trajectory,
its device and the diagnostic log the phone uploaded.

### Feedback, Actions and Instance audit log {#retours-actions-et-registre-dinstance}

:::reperes

- **Feedback** Messages sent from both apps, **To sort** or **Archived**. The message chosen in
  the list opens on the right, with its context (person, app, device, screen, Operation) and the
  diagnostic log. **Link the issue** records a ticket number, **Archive** files it away.
- **Actions** The latest Journal entries of every Operation, with their Operation, their
  Organization and their severity. Search, Type, Severity and Period filter them. **Hide
  sign-ins**, checked by default, leaves out the sign-in entries. An Agent badge follows the name
  of an Agent.
- **Instance audit log** The sensitive actions of Instance Managers, filtered by actor and
  period. It is never erased.

:::

## External access {#accès-externes}

:::reperes

- **Agents** Create an Agent, give it a new key, disable it. See
  [Agents](/app-coordination/agents). The list gives for each Agent who created it and when,
  its Organizations (logo and name, or their number from three on, the list on hover), its
  Role, how many Operations it is in, its status and its last activity. If its Role differs
  between Organizations, the column says "Depends on the Organization" and the detail shows on
  hover. An active Agent without an Organization offers **Add to an Organization**.
- **Applications** Outside software a person can authorize to act with their account. QGIS is
  already there. The list gives the type of each application under its name, the permissions it
  may ask for and its status. Its identifier is copied from the ⋯ menu, **Copy the identifier**.
  **Declare the application** asks for its name, its type, its redirect addresses
  and the permissions it may ask for. **Installed software** has no secret. A **Website** gets a
  secret, shown only once. A redirect address starts with `https://`, or with `http://` to the
  computer itself (`127.0.0.1`, `[::1]` or `localhost`). **Disable** refuses the application from
  its next call, and no one can authorize it any more. **Enable** brings back the access already
  granted. An application cannot be edited or deleted. Each action is written to the Instance
  audit log.
- **API keys** An instance key acts on behalf of whoever creates it, for a single permission:
  issuing Provisioning invites on the Trial Tier. When you create it, choose how long it is
  valid (30, 90 or 365 days) and how many requests it may make per hour (1000 by default).
  Past that, the API answers `429` until the hour is over, counted from its first request of
  that hour. An expired key is refused, then removed from the list; create a new one before
  it expires. The key is shown only once. **Revoke** cuts it off immediately, for good.
  The list gives for each key its name, who created it and when, its first characters, its
  permission, its hourly limit, its expiry date, its status and its last use.

:::

## Server {#serveur}

### Health {#santé}

A sentence at the top says whether all is well. Otherwise it names the first problem: a disk,
the memory, the processor or the network line over its threshold, or a disk full in less than
30 days at the current rate. The processor and the network are judged on the average over the
last 10 minutes, the memory and the disk on the latest reading. With no reading for 10 minutes,
the sentence gives the time of the last one.

**Now** shows the processor, the memory, each disk and the network as they are, whatever the
period chosen below: the percentage, the value out of the total, a bar and the peak of the
period with its time. Without a declared line throughput, the network shows its throughput
alone.

**Over time** holds the period, from 1 hour to 1 year, then the curves of the machine and of
**Faufil** (API requests and errors, latency, real-time connections, database size, positions
received, services and restarts), each with its peak. The sentence, the bar and the curve of a
resource turn amber, then red, from its current value. A past peak does not change the colour.
When collection is not configured on the server, the page says so in one line.

[The Health page: periods from 1 h to 1 year, collection not configured, then the API and database curves](/img/captures/en/coordination/instance-serveur.webp "Collection was not configured on this server: the capture does not show the machine's state.")

### Data {#données}

**Purge position history** erases, for **the whole instance** and every Organization, with the
number of rows of each:

- raw position readings;
- the Assets' trail on the map;
- the Assets' current position.

:::danger
The purge is irreversible: nothing can bring these positions back, and the Replay no longer shows the movements of past Operations.
:::

- **What stays** POIs, the Journal, the Instance audit log, Assignments, Assets and trackers are
  untouched.
- **To confirm** **Purge…** opens a window that gives the total number of rows. You type
  **PURGE**. The purge is written to the Instance audit log with the
  number of rows erased.
- **After** A Faufil Coordination already open keeps its last markers until the page is
  reloaded.
