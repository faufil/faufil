---
title: "API reference"
icon: book-open
description: "Every /v1 route."
share_description: "The routes of Faufil's /v1 API: the permission, parameters, response and errors of each."
---

{/* Écrit par apps/docs/scripts/api-reference.ts depuis apps/api/openapi.json. */}

# API reference

The `/v1` routes, taken from the API's OpenAPI description. Every instance serves this description at `/v1/openapi.json`, readable by any OpenAPI tool.

An address below follows the API's, for example `https://api.faufil.app/v1/me`. Every call carries `Authorization: Bearer <access token>`.

## Account {#compte}

### `GET /me` {#get-me}

The token's person and permissions.

- **Permission**: none, any valid token
- **Response**: `user` (`id`, `name`, `email`), `applicationId`, `permissions`
- **Errors**: 401, 403, 429

## Operations {#operations}

### `GET /operations` {#get-operations}

The Operations the person belongs to.

- **Permission**: `operations:read`
- **Response**: `operations` (`id`, `name`, `status`, `type`, `role`, `perimeter`, `activatedAt`, `plannedEndAt`, `closedAt`, `createdAt`, `updatedAt`)
- **Errors**: 401, 403, 429

## Layers {#calques}

### `POST /operations/{id}/layer-imports` {#post-operations-id-layer-imports}

Send a file to import, and read what it holds.

Formats: geojson, kml, gpx, geopackage, shapefile (a shapefile as a zip). At most 200 MB. Then commit the returned `stageId`.

- **Permission**: `layers:write`
- **Parameters**: `id` (path)
- **Body**: multipart form, `file`
- **Response**: `stageId`, `summary` (`format`, `featureCount`, `byGeometry`, `validCount`, `invalidCount`, `attributes`, `crs`, `extent`, `inPerimeterCount`, `layerNames`, `asLinkedLayer`)
- **Errors**: 400, 401, 403, 413, 422, 429

### `POST /operations/{id}/layer-imports/{stageId}/commit` {#post-operations-id-layer-imports-stageid-commit}

Write a sent file into a layer.

- **Permission**: `layers:write`
- **Parameters**: `id` (path), `stageId` (path)
- **Body**: JSON, `layerId` (optional), `name` (optional), `parentLayerId` (optional), `perimeterOnly` (optional)
- **Response**: `result`
- **Errors**: 400, 401, 403, 404, 429

### `GET /operations/{id}/layers` {#get-operations-id-layers}

Layers, their objects and sources.

- **Permission**: `layers:read`
- **Parameters**: `id` (path)
- **Response**: `layers` (`id`, `parentLayerId`, `name`, `position`, `color`, `strokeWidth`, `fillOpacity`, `defaultVisible`, `createdAt`, `updatedAt`), `features` (`id`, `layerId`, `geometry`, `name`, `description`, `properties`, `color`, `strokeWidth`, `fillOpacity`, `position`, `createdAt`, `updatedAt`), `sources` (`id`, `layerId`, `kind`, `name`, `sourceLabel`, `urlTemplate`, `attribution`, `defaultOpacity`, `defaultVisible`, `position`, `createdAt`), `links` (`layerId`, `sourceKind`, `sourceFormat`, `sourceUrl`, `originalName`, `featureCount`, `status`, `errorMessage`, `refreshedAt`, `createdAt`)
- **Errors**: 401, 403, 429

### `POST /operations/{id}/layers` {#post-operations-id-layers}

Create a layer.

- **Permission**: `layers:write`
- **Parameters**: `id` (path)
- **Body**: JSON, `name`, `parentLayerId` (optional), `color` (optional), `strokeWidth` (optional), `fillOpacity` (optional), `defaultVisible` (optional)
- **Response**: `layer` (`id`, `parentLayerId`, `name`, `position`, `color`, `strokeWidth`, `fillOpacity`, `defaultVisible`, `createdAt`, `updatedAt`)
- **Errors**: 400, 401, 403, 404, 429

### `PATCH /operations/{id}/layers/{layerId}` {#patch-operations-id-layers-layerid}

Change or move a layer: the fields sent.

- **Permission**: `layers:write`
- **Parameters**: `id` (path), `layerId` (path)
- **Body**: JSON, `name` (optional), `color` (optional), `strokeWidth` (optional), `fillOpacity` (optional), `defaultVisible` (optional), `parentLayerId` (optional), `index` (optional)
- **Response**: `layer` (`id`, `parentLayerId`, `name`, `position`, `color`, `strokeWidth`, `fillOpacity`, `defaultVisible`, `createdAt`, `updatedAt`)
- **Errors**: 400, 401, 403, 404, 429

### `DELETE /operations/{id}/layers/{layerId}` {#delete-operations-id-layers-layerid}

Delete a layer and all it holds.

- **Permission**: `layers:write`
- **Parameters**: `id` (path), `layerId` (path)
- **Response**: `deleted` (`layers`, `features`, `sources`)
- **Errors**: 400, 401, 403, 404, 429

### `POST /operations/{id}/layers/{layerId}/features` {#post-operations-id-layers-layerid-features}

Add an object to a layer.

- **Permission**: `layers:write`
- **Parameters**: `id` (path), `layerId` (path)
- **Body**: JSON, `geometry`, `name` (optional), `description` (optional), `properties` (optional), `color` (optional), `strokeWidth` (optional), `fillOpacity` (optional)
- **Response**: `feature` (`id`, `layerId`, `geometry`, `name`, `description`, `properties`, `color`, `strokeWidth`, `fillOpacity`, `position`, `createdAt`, `updatedAt`)
- **Errors**: 400, 401, 403, 404, 429

### `PATCH /operations/{id}/layers/{layerId}/features/{featureId}` {#patch-operations-id-layers-layerid-features-featureid}

Change an object: the fields sent.

- **Permission**: `layers:write`
- **Parameters**: `id` (path), `layerId` (path), `featureId` (path)
- **Body**: JSON, `geometry` (optional), `name` (optional), `description` (optional), `properties` (optional), `color` (optional), `strokeWidth` (optional), `fillOpacity` (optional)
- **Response**: `feature` (`id`, `layerId`, `geometry`, `name`, `description`, `properties`, `color`, `strokeWidth`, `fillOpacity`, `position`, `createdAt`, `updatedAt`)
- **Errors**: 400, 401, 403, 404, 429

### `DELETE /operations/{id}/layers/{layerId}/features/{featureId}` {#delete-operations-id-layers-layerid-features-featureid}

Delete an object.

- **Permission**: `layers:write`
- **Parameters**: `id` (path), `layerId` (path), `featureId` (path)
- **Response**: `deleted` (`featureId`)
- **Errors**: 400, 401, 403, 404, 429

## Positions {#positions}

### `GET /operations/{id}/positions` {#get-operations-id-positions}

The last position of each Asset.

- **Permission**: `positions:read`
- **Parameters**: `id` (path)
- **Response**: `positions` (`assetId`, `lat`, `lon`, `heading`, `speed`, `assetName`, `assetTypeName`, `accuracy`, `lastCapturedAt`)
- **Errors**: 401, 403, 429

### `GET /operations/{id}/positions/history` {#get-operations-id-positions-history}

One Asset's trail over a window.

- **Permission**: `positions:read`
- **Parameters**: `id` (path), `assetId` (query), `since` (query), `until` (query, optional)
- **Response**: `points` (`assetId`, `lat`, `lon`, `heading`, `speed`, `capturedAt`), `truncated`
- **Errors**: 401, 403, 429

## POIs and Zones {#poi-et-zones}

### `GET /operations/{id}/pois` {#get-operations-id-pois}

POIs and their types.

- **Permission**: `places:read`
- **Parameters**: `id` (path)
- **Response**: `pois` (`id`, `name`, `poiTypeId`, `lat`, `lon`, `address`, `dangerous`, `temporary`, `createdAt`, `updatedAt`), `types` (`id`, `name`, `icon`, `color`, `dangerous`, `position`)
- **Errors**: 401, 403, 429

### `GET /operations/{id}/zones` {#get-operations-id-zones}

Zones and their types.

- **Permission**: `places:read`
- **Parameters**: `id` (path)
- **Response**: `zones` (`id`, `name`, `type`, `zoneTypeId`, `geometry`, `status`, `createdAt`, `updatedAt`), `types` (`id`, `name`, `strokeColor`, `strokeStyle`, `strokeWidth`, `fillColor`, `defaultKind`, `position`)
- **Errors**: 401, 403, 429

## Training {#entrainement}

### `POST /training-operations` {#post-training-operations}

Create an open training Operation, its content and its characters.

- **Permission**: `training:write`
- **Body**: JSON, `organizationId`, `name`, `settings` (optional), `assetTypes` (optional), `poiTypes` (optional), `zoneTypes` (optional), `teams` (optional), `assets` (optional), `pois` (optional), `zones` (optional), `layers` (optional), `characters` (optional)
- **Response**: `operation` (`id`, `name`, `url`), `assetTypes`, `poiTypes`, `zoneTypes`, `teams`, `assets`, `characters`, `pois`, `zones`, `layers` (`id`, `features`)
- **Errors**: 400, 401, 403, 404, 429

### `DELETE /training-operations/{id}` {#delete-training-operations-id}

Delete a training Operation and its characters.

- **Permission**: `training:write`
- **Parameters**: `id` (path)
- **Response**: `deleted`
- **Errors**: 400, 401, 403, 404, 429

### `POST /training-operations/{id}/characters/{characterId}/actions` {#post-training-operations-id-characters-characterid-actions}

Make a character act: one gesture of the App Terrain.

- **Permission**: `training:write`
- **Parameters**: `id` (path), `characterId` (path)
- **Body**: JSON, `action`
- **Response**: `id`
- **Errors**: 400, 401, 403, 404, 409, 429

### `POST /training-operations/{id}/close` {#post-training-operations-id-close}

Close a training Operation.

- **Permission**: `training:write`
- **Parameters**: `id` (path)
- **Response**: `status`
- **Errors**: 400, 401, 403, 404, 429

### `GET /training-operations/{id}/state` {#get-training-operations-id-state}

What the person does in the Operation, read in one call.

- **Permission**: `training:write`
- **Parameters**: `id` (path)
- **Response**: `operation` (`id`, `status`), `statuses` (`id`, `code`, `label`, `color`), `assets` (`id`, `name`, `teamId`, `statusId`, `position`), `dispatches` (`id`, `assetId`, `poiId`, `targetAssetId`, `startedAt`, `acknowledgedAt`, `arrivedAt`, `route`), `tours` (`assetId`, `stops`), `alerts` (`id`, `assetId`, `userId`, `cause`, `state`, `openedAt`, `acknowledgedAt`, `acknowledgedBy`, `closedAt`), `messages` (`id`, `authorId`, `targetType`, `targetTeamId`, `targetAssetId`, `text`, `urgent`, `createdAt`), `pois` (`id`, `name`, `poiTypeId`, `lat`, `lon`, `address`, `dangerous`, `temporary`, `createdAt`, `updatedAt`), `zones` (`id`, `name`, `type`, `zoneTypeId`, `geometry`, `status`, `createdAt`, `updatedAt`), `layers` (`layers`, `features`, `sources`, `links`)
- **Errors**: 401, 403, 404, 429

### `GET /training-organizations` {#get-training-organizations}

The Organizations where the person may create a training Operation.

- **Permission**: `training:write`
- **Response**: `organizations` (`id`, `name`, `tag`)
- **Errors**: 401, 403, 429

## Connectors {#connecteurs}

### `POST /readings` {#post-readings}

Send the readings of devices enrolled in a Connector.

Authenticate with the Connector's key: `Authorization: Bearer fck_…`. Each reading has `deviceId`, `lat`, `lon`, `capturedAt` (ISO 8601), and optionally `deviceName`, `accuracy` (m, 30 when absent), `heading` (degrees), `speed` (m/s), `altitude` (m, not kept yet), `batteryLevel` (%). One result per reading, in order: `stored`, `duplicate`, `unknown_device`, `not_linked`, `paused`, `operation_not_open`, `operation_closed`, `too_many`, `invalid`. A refused reading does not stop the others.

- **Permission**: Connector key (`fck_…`)
- **Body**: JSON, `readings`
- **Response**: `results` (`status`)
- **Errors**: 400, 401, 403, 413, 429
