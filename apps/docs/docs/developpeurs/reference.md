---
title: "Référence de l'API"
icon: book-open
description: "Toutes les routes de /v1."
share_description: "Les routes de l'API Faufil /v1 : permission, paramètres, réponse et erreurs de chacune."
---

{/* Écrit par apps/docs/scripts/api-reference.ts depuis apps/api/openapi.json. */}

# Référence de l'API

Les routes de `/v1`, tirées de la description OpenAPI de l'API. Chaque instance sert cette description à `/v1/openapi.json`, lisible par tout outil OpenAPI.

Une adresse ci-dessous suit celle de l'API, par exemple `https://api.faufil.app/v1/me`. Chaque appel porte `Authorization: Bearer <jeton d'accès>`.

## Compte {#compte}

### `GET /me` {#get-me}

La personne du jeton et ses permissions.

- **Permission** : aucune, tout jeton valide
- **Réponse** : `user` (`id`, `name`, `email`), `applicationId`, `permissions`
- **Erreurs** : 401, 403, 429

## Opérations {#operations}

### `GET /operations` {#get-operations}

Les Opérations dont la personne est membre.

- **Permission** : `operations:read`
- **Réponse** : `operations` (`id`, `name`, `status`, `type`, `role`, `perimeter`, `activatedAt`, `plannedEndAt`, `closedAt`, `createdAt`, `updatedAt`)
- **Erreurs** : 401, 403, 429

## Calques {#calques}

### `POST /operations/{id}/layer-imports` {#post-operations-id-layer-imports}

Envoyer un fichier à importer, et lire ce qu'il contient.

Formats : geojson, kml, gpx, geopackage, shapefile (un shapefile dans un zip). Au plus 200 Mo. Envoyer ensuite le `stageId` reçu à la route d'écriture.

- **Permission** : `layers:write`
- **Paramètres** : `id` (chemin)
- **Corps** : formulaire multipart, `file`
- **Réponse** : `stageId`, `summary` (`format`, `featureCount`, `byGeometry`, `validCount`, `invalidCount`, `attributes`, `crs`, `extent`, `inPerimeterCount`, `layerNames`, `asLinkedLayer`)
- **Erreurs** : 400, 401, 403, 413, 422, 429

### `POST /operations/{id}/layer-imports/{stageId}/commit` {#post-operations-id-layer-imports-stageid-commit}

Écrire dans un calque un fichier déjà envoyé.

- **Permission** : `layers:write`
- **Paramètres** : `id` (chemin), `stageId` (chemin)
- **Corps** : JSON, `layerId` (facultatif), `name` (facultatif), `parentLayerId` (facultatif), `perimeterOnly` (facultatif)
- **Réponse** : `result`
- **Erreurs** : 400, 401, 403, 404, 429

### `GET /operations/{id}/layers` {#get-operations-id-layers}

Les calques, leurs objets et leurs sources.

- **Permission** : `layers:read`
- **Paramètres** : `id` (chemin)
- **Réponse** : `layers` (`id`, `parentLayerId`, `name`, `position`, `color`, `strokeWidth`, `fillOpacity`, `defaultVisible`, `createdAt`, `updatedAt`), `features` (`id`, `layerId`, `geometry`, `name`, `description`, `properties`, `color`, `strokeWidth`, `fillOpacity`, `position`, `createdAt`, `updatedAt`), `sources` (`id`, `layerId`, `kind`, `name`, `sourceLabel`, `urlTemplate`, `attribution`, `defaultOpacity`, `defaultVisible`, `position`, `createdAt`), `links` (`layerId`, `sourceKind`, `sourceFormat`, `sourceUrl`, `originalName`, `featureCount`, `status`, `errorMessage`, `refreshedAt`, `createdAt`)
- **Erreurs** : 401, 403, 429

### `POST /operations/{id}/layers` {#post-operations-id-layers}

Créer un calque.

- **Permission** : `layers:write`
- **Paramètres** : `id` (chemin)
- **Corps** : JSON, `name`, `parentLayerId` (facultatif), `color` (facultatif), `strokeWidth` (facultatif), `fillOpacity` (facultatif), `defaultVisible` (facultatif)
- **Réponse** : `layer` (`id`, `parentLayerId`, `name`, `position`, `color`, `strokeWidth`, `fillOpacity`, `defaultVisible`, `createdAt`, `updatedAt`)
- **Erreurs** : 400, 401, 403, 404, 429

### `PATCH /operations/{id}/layers/{layerId}` {#patch-operations-id-layers-layerid}

Modifier ou déplacer un calque : seuls les champs envoyés changent.

- **Permission** : `layers:write`
- **Paramètres** : `id` (chemin), `layerId` (chemin)
- **Corps** : JSON, `name` (facultatif), `color` (facultatif), `strokeWidth` (facultatif), `fillOpacity` (facultatif), `defaultVisible` (facultatif), `parentLayerId` (facultatif), `index` (facultatif)
- **Réponse** : `layer` (`id`, `parentLayerId`, `name`, `position`, `color`, `strokeWidth`, `fillOpacity`, `defaultVisible`, `createdAt`, `updatedAt`)
- **Erreurs** : 400, 401, 403, 404, 429

### `DELETE /operations/{id}/layers/{layerId}` {#delete-operations-id-layers-layerid}

Supprimer un calque et tout ce qu'il contient.

- **Permission** : `layers:write`
- **Paramètres** : `id` (chemin), `layerId` (chemin)
- **Réponse** : `deleted` (`layers`, `features`, `sources`)
- **Erreurs** : 400, 401, 403, 404, 429

### `POST /operations/{id}/layers/{layerId}/features` {#post-operations-id-layers-layerid-features}

Ajouter un objet à un calque.

- **Permission** : `layers:write`
- **Paramètres** : `id` (chemin), `layerId` (chemin)
- **Corps** : JSON, `geometry`, `name` (facultatif), `description` (facultatif), `properties` (facultatif), `color` (facultatif), `strokeWidth` (facultatif), `fillOpacity` (facultatif)
- **Réponse** : `feature` (`id`, `layerId`, `geometry`, `name`, `description`, `properties`, `color`, `strokeWidth`, `fillOpacity`, `position`, `createdAt`, `updatedAt`)
- **Erreurs** : 400, 401, 403, 404, 429

### `PATCH /operations/{id}/layers/{layerId}/features/{featureId}` {#patch-operations-id-layers-layerid-features-featureid}

Modifier un objet : seuls les champs envoyés changent.

- **Permission** : `layers:write`
- **Paramètres** : `id` (chemin), `layerId` (chemin), `featureId` (chemin)
- **Corps** : JSON, `geometry` (facultatif), `name` (facultatif), `description` (facultatif), `properties` (facultatif), `color` (facultatif), `strokeWidth` (facultatif), `fillOpacity` (facultatif)
- **Réponse** : `feature` (`id`, `layerId`, `geometry`, `name`, `description`, `properties`, `color`, `strokeWidth`, `fillOpacity`, `position`, `createdAt`, `updatedAt`)
- **Erreurs** : 400, 401, 403, 404, 429

### `DELETE /operations/{id}/layers/{layerId}/features/{featureId}` {#delete-operations-id-layers-layerid-features-featureid}

Supprimer un objet.

- **Permission** : `layers:write`
- **Paramètres** : `id` (chemin), `layerId` (chemin), `featureId` (chemin)
- **Réponse** : `deleted` (`featureId`)
- **Erreurs** : 400, 401, 403, 404, 429

## Positions {#positions}

### `GET /operations/{id}/positions` {#get-operations-id-positions}

La dernière position de chaque Moyen.

- **Permission** : `positions:read`
- **Paramètres** : `id` (chemin)
- **Réponse** : `positions` (`assetId`, `lat`, `lon`, `heading`, `speed`, `assetName`, `assetTypeName`, `accuracy`, `lastCapturedAt`)
- **Erreurs** : 401, 403, 429

### `GET /operations/{id}/positions/history` {#get-operations-id-positions-history}

La Trace d'un Moyen entre deux dates.

- **Permission** : `positions:read`
- **Paramètres** : `id` (chemin), `assetId` (requête), `since` (requête), `until` (requête, facultatif)
- **Réponse** : `points` (`assetId`, `lat`, `lon`, `heading`, `speed`, `capturedAt`), `truncated`
- **Erreurs** : 401, 403, 429

## POI et Zones {#poi-et-zones}

### `GET /operations/{id}/pois` {#get-operations-id-pois}

Les POI et leurs types.

- **Permission** : `places:read`
- **Paramètres** : `id` (chemin)
- **Réponse** : `pois` (`id`, `name`, `poiTypeId`, `lat`, `lon`, `address`, `dangerous`, `temporary`, `createdAt`, `updatedAt`), `types` (`id`, `name`, `icon`, `color`, `dangerous`, `position`)
- **Erreurs** : 401, 403, 429

### `GET /operations/{id}/zones` {#get-operations-id-zones}

Les Zones et leurs types.

- **Permission** : `places:read`
- **Paramètres** : `id` (chemin)
- **Réponse** : `zones` (`id`, `name`, `type`, `zoneTypeId`, `geometry`, `status`, `createdAt`, `updatedAt`), `types` (`id`, `name`, `strokeColor`, `strokeStyle`, `strokeWidth`, `fillColor`, `defaultKind`, `position`)
- **Erreurs** : 401, 403, 429

## Entraînement {#entrainement}

### `POST /training-operations` {#post-training-operations}

Créer une Opération d'entraînement ouverte, son contenu et ses personnages.

- **Permission** : `training:write`
- **Corps** : JSON, `organizationId`, `name`, `settings` (facultatif), `assetTypes` (facultatif), `poiTypes` (facultatif), `zoneTypes` (facultatif), `teams` (facultatif), `assets` (facultatif), `pois` (facultatif), `zones` (facultatif), `layers` (facultatif), `characters` (facultatif)
- **Réponse** : `operation` (`id`, `name`, `url`), `assetTypes`, `poiTypes`, `zoneTypes`, `teams`, `assets`, `characters`, `pois`, `zones`, `layers` (`id`, `features`)
- **Erreurs** : 400, 401, 403, 404, 429

### `DELETE /training-operations/{id}` {#delete-training-operations-id}

Supprimer une Opération d'entraînement et ses personnages.

- **Permission** : `training:write`
- **Paramètres** : `id` (chemin)
- **Réponse** : `deleted`
- **Erreurs** : 400, 401, 403, 404, 429

### `POST /training-operations/{id}/characters/{characterId}/actions` {#post-training-operations-id-characters-characterid-actions}

Faire agir un personnage : un geste de l'App Terrain.

- **Permission** : `training:write`
- **Paramètres** : `id` (chemin), `characterId` (chemin)
- **Corps** : JSON, `action`
- **Réponse** : `id`
- **Erreurs** : 400, 401, 403, 404, 409, 429

### `POST /training-operations/{id}/close` {#post-training-operations-id-close}

Clôturer une Opération d'entraînement.

- **Permission** : `training:write`
- **Paramètres** : `id` (chemin)
- **Réponse** : `status`
- **Erreurs** : 400, 401, 403, 404, 429

### `GET /training-operations/{id}/state` {#get-training-operations-id-state}

Ce que fait la personne dans l'Opération, lu en un seul appel.

- **Permission** : `training:write`
- **Paramètres** : `id` (chemin)
- **Réponse** : `operation` (`id`, `status`), `statuses` (`id`, `code`, `label`, `color`), `assets` (`id`, `name`, `teamId`, `statusId`, `position`), `dispatches` (`id`, `assetId`, `poiId`, `targetAssetId`, `startedAt`, `acknowledgedAt`, `arrivedAt`, `route`), `tours` (`assetId`, `stops`), `alerts` (`id`, `assetId`, `userId`, `cause`, `state`, `openedAt`, `acknowledgedAt`, `acknowledgedBy`, `closedAt`), `messages` (`id`, `authorId`, `targetType`, `targetTeamId`, `targetAssetId`, `text`, `urgent`, `createdAt`), `pois` (`id`, `name`, `poiTypeId`, `lat`, `lon`, `address`, `dangerous`, `temporary`, `createdAt`, `updatedAt`), `zones` (`id`, `name`, `type`, `zoneTypeId`, `geometry`, `status`, `createdAt`, `updatedAt`), `layers` (`layers`, `features`, `sources`, `links`)
- **Erreurs** : 401, 403, 404, 429

### `GET /training-organizations` {#get-training-organizations}

Les Organisations où la personne peut créer une Opération d'entraînement.

- **Permission** : `training:write`
- **Réponse** : `organizations` (`id`, `name`, `tag`)
- **Erreurs** : 401, 403, 429

## Connecteurs {#connecteurs}

### `POST /readings` {#post-readings}

Envoyer les relevés des appareils inscrits dans un Connecteur.

S'authentifier avec la clé du Connecteur : `Authorization: Bearer fck_…`. Chaque relevé porte `deviceId`, `lat`, `lon`, `capturedAt` (ISO 8601), et au choix `deviceName`, `accuracy` (m, 30 sans valeur), `heading` (degrés), `speed` (m/s), `altitude` (m, pas encore gardée), `batteryLevel` (%). Un résultat par relevé, dans l'ordre : `stored`, `duplicate`, `unknown_device`, `not_linked`, `paused`, `operation_not_open`, `operation_closed`, `too_many`, `invalid`. Un relevé refusé n'empêche pas les autres.

- **Permission** : clé de Connecteur (`fck_…`)
- **Corps** : JSON, `readings`
- **Réponse** : `results` (`status`)
- **Erreurs** : 400, 401, 403, 413, 429
