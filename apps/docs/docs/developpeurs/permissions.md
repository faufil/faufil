---
title: Permissions
icon: shield-check
description: Ce que chaque permission ouvre.
share_description: "Les permissions d'une application Faufil : Opérations, calques, positions, POI, Zones et entraînement."
---

# Permissions

Une application demande ses permissions dans `scope`. La personne les voit sur la page d'accord,
sous le nom indiqué ci-dessous. L'application ne peut demander que celles que le Gestionnaire
d'instance a déclarées pour elle.

## La liste

:::reperes

- **`operations:read`** « Voir vos opérations ». La liste des Opérations dont la personne est
  membre, avec son Rôle dans chacune.
- **`layers:read`** « Voir les calques ». Les calques d'une Opération, leurs objets et leurs
  sources.
- **`layers:write`** « Modifier les calques ». Créer, modifier et supprimer un calque ou un
  objet, et importer un fichier. La personne doit être Admin ou Éditeur de l'Opération.
- **`positions:read`** « Voir les positions des équipes ». La dernière position de chaque Moyen
  et la Trace d'un Moyen.
- **`places:read`** « Voir les POI et les zones ». Les POI, les Zones et leurs types.
- **`training:write`** « Créer et animer des Opérations d'entraînement ». Créer une Opération
  d'entraînement avec son contenu et ses personnages, dans une Organisation où la personne est
  Admin ou Éditeur, faire agir les personnages, lire l'Opération, la clôturer et la supprimer.
  Une Organisation à l'essai ne peut pas en créer. La permission n'agit que sur
  les Opérations d'entraînement que la même application a créées pour la même personne.

:::

`GET /v1/me` ne demande aucune permission. La [référence](/developpeurs/reference) donne la
permission de chaque route.

## Les positions sont des données de personnes

Une position dit où se trouve un équipier, et une Trace par où il est passé. Ne demandez
`positions:read` que si l'application en a besoin, gardez les positions le moins longtemps
possible, et dites aux personnes ce que l'application en fait.

## Opérations d'entraînement

`POST /v1/training-operations` crée l'Opération ouverte en un seul appel. Si une étape échoue,
rien ne reste. Le type est toujours entraînement, et la personne en est Admin.

Un personnage est un compte qui ne sert que dans cette Opération. Il ne peut pas se connecter, ne
reçoit aucun e-mail et est supprimé avec l'Opération. Une Opération a au plus 20 personnages, et
une application n'a qu'une Opération d'entraînement ouverte à la fois pour une même personne.

### Faire agir les personnages

`POST /v1/training-operations/{id}/characters/{characterId}/actions` fait faire un geste à un
personnage, comme un équipier dans l'App Terrain. Le corps est `{ "action": { "type": … } }`, et
`type` vaut :

- `positions` : jusqu'à 100 positions, datées. Une position peut être dans le passé, par exemple
  après une zone sans réseau : elle entre dans la Trace.
- `message` : écrire un Message à toute l'Opération, à une Équipe ou à un Moyen.
- `raiseSos`, puis `liftSos` avec l'`alertId` reçu.
- `setStatus` : changer le statut de son Moyen.
- `acceptDispatch` et `arrive`, avec le `dispatchId` d'une Dépêche.
- `startSoloOuting`, puis `checkIn` et `endSoloOuting` avec le `soloOutingId` reçu.

Un geste passe par les mêmes contrôles que dans l'App Terrain, et il écrit dans le Journal. Un
SOS ouvre une vraie Alerte : la personne reçoit aussi l'e-mail d'Alerte. Une fois l'Opération
clôturée, les gestes sont refusés (409).

### Lire ce que fait la personne

`GET /v1/training-operations/{id}/state` rend en un seul appel le statut de l'Opération, les
Moyens et leur dernière position, les Dépêches et leurs itinéraires, les Tournées, les Alertes et
l'heure de leur prise en charge, les 100 derniers Messages, les POI, les Zones et les calques. Il
est prévu pour être appelé toutes les 5 secondes.

`POST /v1/training-operations/{id}/close` clôture l'Opération. `DELETE
/v1/training-operations/{id}` la supprime avec ses personnages. Une Opération que l'application n'a
pas créée répond 404, même si la personne en est membre.

## offline_access

`offline_access` demande un jeton de renouvellement, pour que l'accès dure plus que la session du
navigateur. La page d'accord ne le montre pas à la personne. Voir
[Autorisation](/developpeurs/autorisation#durée-et-renouvellement).
