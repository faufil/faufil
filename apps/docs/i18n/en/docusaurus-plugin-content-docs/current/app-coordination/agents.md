---
sidebar_position: 7
title: Agents
icon: bot
description: Connect a tool to an Operation.
share_title: "Agents and MCP access"
share_description: "Create an account with a key and no password, to connect a tool to Faufil."
---

# Agents: connecting an MCP client

An **Agent** is an instance account with no password and no sign-in link: it identifies itself only
with a **key**. An MCP client (Claude Code, a Claude connector, a client running on a local model)
connects with that key and reads, or acts, on the instance with the Roles the Agent was given.

The connection point is `/mcp` on the API address, over HTTP (the "Streamable HTTP" transport of the
MCP specification). It is the same in development, self-hosted and on the cloud.

## Create an Agent and bring it into an Organization {#créer-un-agent-et-le-faire-entrer-dans-une-organisation}

1. **Create the Agent.**\
   An **Instance Manager** opens the Instance administration, **External access ›
   Agents**, and clicks **Create an agent**. They give it a name ("Debug agent"), shown in the
   Journal on each of its actions.
2. **Bring it into your Organizations.**\
   The same window lists the Organizations you are Admin of: tick the ones the Agent joins and
   pick its Organization Role, then click **Create and connect**. Without an Organization, the
   Agent sees nothing.
3. **Copy the key right away.**\
   The **Connect** window shows it **only once**, with the command or settings ready to copy for
   each client (see [Connect a client](#brancher-un-client)). It then waits for the Agent's first
   call and shows **Connected**.
4. **For another Organization**, its Admin clicks **Invite › An agent** on the **People** page,
   then picks the Agent and its Organization Role.
5. **Bring it into an Operation.**\
   Like a person: an Operation Admin or Editor adds it, or the Agent adds itself if it is Admin
   or Editor of its Organization.

[The Connect window: the key shown only once, the Claude Code command ready to copy and the wait for the first call](/img/captures/en/coordination/connecter-un-agent.webp)

:::reperes[Then]

- **Details** An Agent's ⋯ menu, **Open details**, shows its Organizations and Operations with
  its Role in each, its latest Journal entries and refused calls, and its key. The Role can only
  be changed there where you are Admin.
- **Make Observer** Makes the Agent read-only in an Operation, in one click.
- **New key** Issues another one if it is lost. The old one stops working right away.
- **Disable everywhere** Cuts the Agent off everywhere, immediately: its keys are refused from
  the next call.
- **Enable** Puts the Agent back in service without bringing back its old keys: then click
  **New key**.
- **Rename** Changes the name the Journal shows for its next actions.
- **Roles** Removal and Organization Role changes also work as for a person. An Editor does not
  see **An agent** in the **Invite** menu.

:::

The Agent carries the **Agent** badge wherever members are listed. Its technical address is
shown nowhere: under its name, **People** shows who created it, and **Participants** its
Organization Role. On **People**, the **People** and **Agents** filters tell them apart.

## Connect a client {#brancher-un-client}

The **Connect** window gives these values ready to copy, in three tabs: **Claude Code**,
**Claude connector** and **Other MCP client**. The address is the API address followed by `/mcp`,
for example `https://api.example.org/mcp`.

:::reperes[The key goes in a header, never in the address]

- **`Authorization`** `Bearer <key>`
- **`x-api-key`** `<key>`

:::

:::danger
With no key, an unknown key, or the key of a disabled Agent, the answer is `401` and no tool is offered.
:::

### Claude Code {#claude-code}

```bash
claude mcp add --transport http faufil https://api.example.org/mcp \
  --header "Authorization: Bearer <key>"
```

### Claude connector {#connecteur-claude}

In Claude: **Settings › Connectors › Add custom connector**. Enter the name `Faufil`, the address
`…/mcp`, the header `Authorization` and the value `Bearer <key>`.

### Other MCP client {#autre-client-mcp}

In a client that accepts a remote MCP server with a fixed header, enter the address `…/mcp` and the
header `Authorization: Bearer <key>` (or `x-api-key`).

The endpoint follows the MCP specification
with no client-specific extension (streamable HTTP transport). A client that speaks that transport
can connect, as long as it can reach the API. An instance on `localhost` is only reachable from the same machine.

## The tools {#les-outils}

| Tool | What it does |
| --- | --- |
| `faufil_whoami` | The Agent, its Organizations and its Organization Role in each. |
| `faufil_list_operations` | The Operations it can see, with type (`TRAINING` or `REAL`), status and Operation Role. An Operation of the Agent's Organizations where it has no role shows `myRole: null`: an Agent that is Admin or Editor of the Organization enters it with `operationMember.selfPromote`. |
| `faufil_operation_summary` | One Operation: settings, Assets with status and position freshness, members and roles, latest Journal entries. |
| `faufil_asset_positions` | An Asset's track between two instants. `stepMinutes` sets the least gap between two points (1 minute by default, 0 keeps them all). `truncated: true` means points were left out. |
| `faufil_list_procedures` | The catalogue of API procedures an Agent can reach: one line per procedure with its input fields. With `filter`, the procedures whose path contains that text, with the full schema of their input. |
| `faufil_call` | Calls a procedure from the catalogue. A procedure that returns nothing answers `{"ok": true}`. An error comes back as a tool error with its code (`FORBIDDEN`, `NOT_FOUND`...). |

The account (password, sessions), API keys, Agent management and instance administration are never
available to an Agent, whatever its role.

## Good to know {#à-savoir}

- **The Agent does everything its role allows**, including in a `REAL` Operation: dispatch, Asset
  status, Assignment, message. The control is the role given in each Operation; switching the Agent
  to Observer makes it read-only.
- **Its actions are signed with its name** in the Journal.
- **What it reads goes to the provider of the model you chose.** A local model sends nothing out.
- **It can neither open nor send an attachment.** It reads the name and size of a photo or PDF
  attached to a message. A photo can show people, so it does not go to the model provider.
- **A message written by the field can be taken for an instruction** by the model. Give the Agent
  the lowest role that is enough.
- **Disabling it cuts everything**: its key is refused from the next call.
