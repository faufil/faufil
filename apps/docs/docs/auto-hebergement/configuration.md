---
sidebar_position: 9
title: Référence de configuration
icon: notebook-text
description: "Chaque réglage de l'instance, dans deploy/.env."
share_description: "Chaque réglage d'une instance Faufil auto-hébergée dans deploy/.env : ceux à remplir, ceux générés, ceux facultatifs."
pastilles: [Auto-hébergement]
---

# Référence de configuration

Toute la configuration tient dans `deploy/.env`. Après une modification, appliquez-la
avec `./deploy/faufil start` (les services concernés redémarrent). Le proxy redémarre
aussi quand `deploy/Caddyfile` ou un fichier de `deploy/certs/` a changé.

L'API vérifie sa configuration au démarrage : une valeur invalide l'arrête avec un
message qui nomme la variable en cause (`./deploy/faufil logs api`).

## À remplir

| Variable | Rôle |
|---|---|
| `FAUFIL_DOMAIN` | Domaine de l'instance. L'App Coordination est servie sur `app.<domaine>`, l'API sur `api.<domaine>` |
| `FAUFIL_APP_HOST`, `FAUFIL_API_HOST` | À la place de `FAUFIL_DOMAIN` : les deux noms de votre choix |
| `ACME_EMAIL` | Adresse prévenue par Let's Encrypt |
| `SMTP_HOST`, `SMTP_PORT` | Relais d'e-mails |
| `SMTP_USER`, `SMTP_PASSWORD` | Identifiants SMTP (vides pour un relais sans authentification) |
| `SMTP_FROM` | Expéditeur, par exemple `Faufil <faufil@mon-asso.org>` |
| `SMTP_SECURE` | `true` pour le TLS direct (port 465), sinon laisser vide |

## Certificat interne

Sans sortie Internet, à la place de Let's Encrypt. Voir
[Sécurité › Utiliser un certificat interne](/auto-hebergement/securite#utiliser-un-certificat-interne).

| Variable | Rôle |
|---|---|
| `FAUFIL_TLS_CERT` | Nom du certificat dans `deploy/certs/`, sans chemin. Il couvre les deux noms de l'instance. Vide : Let's Encrypt |
| `FAUFIL_TLS_KEY` | Nom de sa clé privée dans `deploy/certs/`. À renseigner avec `FAUFIL_TLS_CERT` |

## Générées par `init`, à ne pas changer

| Variable | Rôle |
|---|---|
| `BETTER_AUTH_SECRET` | Signe les sessions. La changer déconnecte tout le monde |
| `POSTGRES_PASSWORD` | Mot de passe de la base |
| `MQTT_PASSWORD` | Mot de passe du bus des positions |

## Supervision du terrain

| Variable | Défaut | Rôle |
|---|---|---|
| `FAUFIL_TRACKER_STALE_WARNING_SECONDS` | `60` | Une balise passe « En retard » après ce délai sans position |
| `FAUFIL_TRACKER_STALE_SILENT_SECONDS` | `300` | Puis « Perdue de vue » |
| `FAUFIL_TRACKER_LOW_BATTERY_PERCENT` | `20` | Seuil de batterie faible |

## Machine et alertes

| Variable | Rôle |
|---|---|
| `FAUFIL_METRICS_DISK_MOUNTPOINTS` | Points de montage suivis, séparés par des virgules (`/` par défaut) |
| `FAUFIL_NETWORK_CAPACITY_MBPS` | Débit de la ligne en Mbit/s, pour le réseau en pourcentage et ses alertes |
| `UPTIME_PUSH_REALTIME`, `_DISK`, `_CAPACITY`, `_CPU`, `_NETWORK`, `_BACKUP` | Adresses des moniteurs Uptime Kuma, voir [Administrer](/auto-hebergement/administration#surveiller-la-machine) |
| `UPTIME_PUSH_RAID` | Facultative. Adresse du moniteur du miroir de disques, si le serveur a un RAID logiciel |
| `SENTRY_DSN` | Envoi des erreurs à un Sentry. Vide : rien n'est envoyé à personne |

## Sauvegardes externes

`RESTIC_REPOSITORY`, `RESTIC_PASSWORD`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` :
voir [Sauvegardes](/auto-hebergement/sauvegardes).

## Services facultatifs

| Variable | Rôle |
|---|---|
| `COMPOSE_PROFILES` | Services facultatifs à lancer, par exemple `ors,tileserver` |
| `ORS_BASE_URL`, `ORS_COVERAGE_EXTENT` | Calcul d'itinéraire, voir [Options](/auto-hebergement/options) |
| `GEOCODER_KIND`, `GEOCODER_BASE_URL` | Recherche d'adresse, voir [Options](/auto-hebergement/options) |
| `FAUFIL_MAP_STYLE_URL` | Style du fond de carte « Rues » des deux apps, qui devient le fond par défaut. Vide : OpenFreeMap |
| `FAUFIL_TERRAIN_URL` | Relief de la carte 3D de Faufil Coordination. Vide : Mapterhorn. `off` : pas de 3D. Voir [Options](/auto-hebergement/options) |

## Accès de secours

| Variable | Rôle |
|---|---|
| `FAUFIL_INITIAL_INSTANCE_MANAGER_EMAIL` | Compte qui redevient Gestionnaire d'instance au démarrage si l'instance n'en a plus aucun. Voir [Dépannage](/auto-hebergement/depannage#jai-perdu-laccès-gestionnaire-dinstance) |

## Ne pas modifier

`FAUFIL_DEPLOYMENT_MODE` vaut `self-hosted`, fixé par `deploy/compose.yml`. La valeur
`cloud` est réservée à l'instance du projet : elle ferme l'écran de création du premier
compte et la création libre
d'Organisations, et attend des clés que vous n'avez pas.
