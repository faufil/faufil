---
title: Permissions
icon: shield-check
description: What each permission opens.
share_description: "The permissions of a Faufil application: Operations, layers, positions, POIs, Zones and training."
---

# Permissions

An application asks for its permissions in `scope`. The person sees them on the consent page,
under the name given below. The application can only ask for those the Instance Manager declared
for it.

## The list {#la-liste}

:::reperes

- **`operations:read`** "See your operations". The Operations the person belongs to, with their
  Role in each.
- **`layers:read`** "See layers". An Operation's layers, their objects and their sources.
- **`layers:write`** "Edit layers". Create, change and delete a layer or an object, and import a
  file. The person must be an Admin or Editor of the Operation.
- **`positions:read`** "See team positions". The last position of each Asset and the Trail of an
  Asset.
- **`places:read`** "See POIs and zones". POIs, Zones and their types.
- **`training:write`** "Create and run training operations". Create a training Operation with
  its content and its characters, in an Organization where the person is an Admin or Editor,
  make the characters act, read the Operation, close it and delete it. A trial Organization
  cannot create one. The permission only acts on the training Operations the same application
  created for the same person.

:::

`GET /v1/me` needs no permission. The [reference](/developpeurs/reference) gives the permission of
each route.

## Positions are personal data {#les-positions-sont-des-données-de-personnes}

A position tells where a team member is, and a Trail where they went. Only ask for
`positions:read` if the application needs it, keep positions as briefly as you can, and tell
people what the application does with them.

## Training Operations {#opérations-dentraînement}

`POST /v1/training-operations` creates the open Operation in a single call. If a step fails,
nothing is left. The type is always training, and the person is its Admin.

A character is an account used only in that Operation. It cannot sign in, receives no e-mail and
is deleted with the Operation. An Operation has at most 20 characters, and an application has only
one open training Operation at a time for the same person.

### Make the characters act {#faire-agir-les-personnages}

`POST /v1/training-operations/{id}/characters/{characterId}/actions` has a character make one
gesture, as a team member would in the App Terrain. The body is `{ "action": { "type": … } }`,
and `type` is one of:

- `positions`: up to 100 dated positions. A position may be in the past, for instance after an
  area with no network: it enters the Trail.
- `message`: write a Message to the whole Operation, a Team or an Asset.
- `raiseSos`, then `liftSos` with the `alertId` received.
- `setStatus`: change the status of its Asset.
- `acceptDispatch` and `arrive`, with the `dispatchId` of a Dispatch.
- `startSoloOuting`, then `checkIn` and `endSoloOuting` with the `soloOutingId` received.

A gesture goes through the same checks as in the App Terrain, and it writes to the Journal. A SOS
opens a real Alert: the person also receives the Alert e-mail. Once the Operation is closed,
gestures are refused (409).

### Read what the person does {#lire-ce-que-fait-la-personne}

`GET /v1/training-operations/{id}/state` returns in one call the Operation's status, the Assets
and their last position, the Dispatches and their routes, the Tours, the Alerts and when they were
taken in charge, the last 100 Messages, the POIs, the Zones and the layers. It is meant to be
called every 5 seconds.

`POST /v1/training-operations/{id}/close` closes the Operation. `DELETE
/v1/training-operations/{id}` deletes it with its characters. An Operation the application did not
create answers 404, even if the person is a member.

## offline_access {#offline_access}

`offline_access` asks for a refresh token, so that access outlasts the browser session. The
consent page does not show it to the person. See
[Authorization](/developpeurs/autorisation#durée-et-renouvellement).
