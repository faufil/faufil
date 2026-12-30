---
sidebar_position: 1
slug: /auto-hebergement
title: Vue d'ensemble
icon: server
description: "Installer Faufil sur votre propre serveur."
share_description: "Installer Faufil sur votre propre serveur : ce que l'instance contient, ce qui diffère de l'instance du projet et les étapes du guide."
pastilles: [Auto-hébergement]
---

# Héberger votre propre instance Faufil

Faufil est un logiciel libre (AGPL), et son [code est public](https://github.com/faufil/faufil). Vous pouvez l'installer gratuitement sur votre
propre serveur. Vos données restent sur ce serveur, et le projet Faufil n'y a pas accès.

Ce guide va de l'installation à une instance en service, puis explique comment la
mettre à jour et l'administrer. Il suffit de savoir se connecter à un serveur en SSH
et d'y copier des commandes.

## Ce que vous obtenez

Une seule machine fait tourner l'ensemble, avec Docker Compose :

| Service | Rôle |
|---|---|
| **App Coordination** | L'application web de pilotage, à `https://app.votre-domaine` |
| **API** | Le serveur de Faufil, à `https://api.votre-domaine`, utilisé par l'App Coordination et l'App Terrain |
| **Caddy** | Le point d'entrée HTTPS. Obtient et renouvelle seul les certificats |
| **PostgreSQL** | La base de données (avec PostGIS et TimescaleDB) |
| **MQTT** | Le bus interne des positions en temps réel |
| **ntfy** | Serveur de notifications Android sans Google (UnifiedPush). L'App Terrain ne s'en sert pas encore |
| **node-exporter** | Les mesures de la machine, pour la page Santé de l'administration |
| **Sauvegarde** | Copie quotidienne de la base |
| **Tâches planifiées** | Purges, statistiques, fin des Opérations |

## Ce qui diffère de l'instance du projet

Ce que l'auto-hébergement ne fait pas aujourd'hui :

- **Pas de notifications poussées**, ni sur Android ni sur iPhone. Sur iPhone, elles
  passent par Apple avec une clé qui reste sur l'instance du projet. Sur Android, la
  voie sans Google (UnifiedPush) n'est pas encore branchée dans l'App Terrain. L'app
  reçoit les nouvelles quand elle est ouverte, et rattrape le reste quand on y revient.
- **HTTPS obligatoire pour l'App Terrain.** Le profil « Boîtier local », qui joint un
  serveur en `http://` sur le réseau local, ne fonctionne pas encore avec cette
  installation. Voir [Connecter les applications](/auto-hebergement/applications#un-serveur-sur-le-réseau-local).
- **Fonds de carte tiers.** Les cartes viennent de fournisseurs publics (OpenFreeMap,
  Esri, OpenTopoMap). Les appareils qui affichent la carte leur envoient leur adresse
  IP et la zone affichée. Vous pouvez servir vos propres tuiles, voir
  [Options](/auto-hebergement/options).
- **Pas de recherche d'adresse.** Le géocodeur (Photon) n'est pas inclus. Voir
  [Options](/auto-hebergement/options).
- **Pas de calcul d'itinéraire par défaut.** openrouteservice est fourni en option.
- **Pas de pont TAK.** Il n'existe encore sur aucune instance.

## Le parcours

1. [Prérequis](/auto-hebergement/prerequis) : un serveur, un nom de domaine, un
   compte d'envoi d'e-mails.
2. [Installation](/auto-hebergement/installation) : quelques commandes, puis l'écran
   de création du premier compte.
3. [Connecter les applications](/auto-hebergement/applications) : l'App Coordination et
   l'App Terrain.
4. [Mettre à jour](/auto-hebergement/mise-a-jour)
5. [Administrer](/auto-hebergement/administration) : comptes, Organisations,
   supervision.
6. [Sauvegarder et restaurer](/auto-hebergement/sauvegardes)
7. [Sécurité](/auto-hebergement/securite) : ce que vous devez savoir en tant que
   responsable de l'instance.
8. [Référence de configuration](/auto-hebergement/configuration)
9. [Dépannage](/auto-hebergement/depannage)

## Obtenir de l'aide

Posez vos questions dans les [tickets du dépôt Faufil](https://github.com/faufil/faufil/issues), sur GitHub. Ils sont
publics : n'y mettez ni secret, ni donnée de votre instance.

Signalez une faille de sécurité en privé, comme l'explique le fichier
[SECURITY.md](https://github.com/faufil/faufil/blob/main/SECURITY.md).
