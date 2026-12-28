---
title: Démarrer avec l'API
icon: play
description: Ce qu'une application peut faire, et son premier appel.
share_description: "Brancher une application sur Faufil : la faire déclarer sur une instance, puis appeler l'API /v1."
---

# Démarrer avec l'API

Une application externe lit et écrit des données de Faufil pour une personne, avec son accord.
Elle passe par l'API `/v1`, en HTTP et JSON. Le plugin QGIS fonctionne ainsi.

## Ce qu'une application peut faire

- Lire les Opérations dont la personne est membre.
- Lire les calques, leurs objets et leurs sources. Créer, modifier et supprimer un calque ou un
  objet, et importer un fichier dans un calque.
- Lire la dernière position de chaque Moyen, et la Trace d'un Moyen entre deux dates.
- Lire les POI, les Zones et leurs types.

Elle n'a jamais plus de droits que la personne. Elle n'a que les
[permissions](/developpeurs/permissions) que la personne a acceptées, et chaque appel passe par le
Rôle de la personne dans l'Opération : un Observateur ne modifie pas un calque, même avec
`layers:write`. Ce que l'application écrit est signé du nom de la personne au Journal.

## Faire déclarer l'application

Une instance ne connaît que les applications que son Gestionnaire d'instance a déclarées, dans
l'[Administration d'instance](/app-coordination/administration-instance), page **Applications**.
Donnez-lui :

- **Le nom de l'application**, affiché à la personne quand elle donne son accord.
- **Son type.** Un **Logiciel installé** tourne sur le poste de la personne (un script, un
  programme, un plugin) et n'a pas de secret. Un **Site web** tourne sur un serveur, qui garde un
  secret.
- **Ses adresses de retour**, où le navigateur revient après l'accord. Pour un logiciel installé,
  `http://127.0.0.1/callback` accepte n'importe quel port du poste. Pour un site web, une adresse
  en `https://`.
- **Les permissions** qu'elle pourra demander.

Le Gestionnaire d'instance vous donne en retour l'identifiant de l'application (`client_id`) et,
pour un site web, son secret. Le secret ne s'affiche qu'une fois.

## Premier appel

Une fois l'[autorisation](/developpeurs/autorisation) obtenue, l'application a un jeton d'accès.
`GET /v1/me` dit à qui il appartient et ce qu'il permet. L'API est à l'adresse de l'API de
l'instance : `https://api.faufil.app` sur Faufil, `https://api.votre-domaine` sur une instance
auto-hébergée.

```bash
curl -H "Authorization: Bearer $FAUFIL_TOKEN" https://api.faufil.app/v1/me
```

```json
{
	"user": {
		"id": "01a2b3c4-0000-7000-8000-000000000001",
		"name": "Camille Morel",
		"email": "camille.morel@secours-du-val.example"
	},
	"applicationId": "01a2b3c4-0000-7000-8000-0000000000aa",
	"permissions": ["operations:read", "layers:read"]
}
```

L'[exemple](/developpeurs/exemple) fait tout le parcours, de la connexion à la liste des
Opérations.
