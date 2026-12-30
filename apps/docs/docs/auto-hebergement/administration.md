---
sidebar_position: 6
title: Administrer
icon: wrench
description: "Faire tourner l'instance au quotidien."
share_title: "Administrer son instance"
share_description: "Faire tourner une instance Faufil au quotidien : commandes du serveur, Organisations, comptes et surveillance de la machine."
pastilles: [Auto-hébergement]
---

# Administrer votre instance

## Les commandes du serveur

| Commande | Effet |
|---|---|
| `./deploy/faufil status` | État de chaque service et adresse de l'App Coordination |
| `./deploy/faufil logs [service]` | Journaux, par exemple `logs api` |
| `./deploy/faufil stop` / `start` | Arrêter, démarrer |
| `./deploy/faufil update` | [Mettre à jour](/auto-hebergement/mise-a-jour) |
| `./deploy/faufil backup` / `restore` | [Sauvegarder et restaurer](/auto-hebergement/sauvegardes) |

## L'administration d'instance

Le compte créé à l'installation est **Gestionnaire d'instance**. Il trouve
**Administration d'instance** dans l'App Coordination (`/instance-admin`). Les autres comptes
ne la voient pas.

Un Gestionnaire d'instance **voit** toutes les Organisations, mais ne peut **agir**
dans une Opération que s'il y a un rôle. Chaque consultation nominative (fiche
utilisateur, Journal, diagnostic d'appareil) s'écrit au **Registre d'instance**, qui ne
s'efface pas.

La Vue d'ensemble sert de page d'accueil, avec l'encart **À traiter**. Le menu à gauche range
les autres pages en quatre groupes :

- **Comptes** : les Organisations, les Invitations et les Utilisateurs.
- **Activité** : les Opérations, le Terrain (fraîcheur des balises et des téléphones), les
  Retours envoyés depuis les apps, les Actions et le Registre d'instance.
- **Accès externes** : les Agents, les Applications et les Clés d'API.
- **Serveur** : **Santé** montre la machine et ce que Faufil consomme lui-même, sur 1 heure à
  1 an. **Données** purge tout l'historique de position de l'instance, en une fois.

Chaque page est décrite dans
[Administration d'instance](/app-coordination/administration-instance).

## Organisations et comptes

- Sur votre instance, toute personne connectée peut **créer une Organisation**.
- Pour faire créer une Organisation par quelqu'un qui n'a pas encore de compte,
  cliquez sur **Inviter une Organisation**, page **Organisations** ou **Invitations** : la personne
  crée son compte et son Organisation, et en devient Admin.
- Il n'y a pas d'inscription publique : chaque compte naît d'une invitation.
- Pour donner le rôle de Gestionnaire d'instance à une autre personne : page
  **Utilisateurs**, menu **⋯** du compte, **Nommer Gestionnaire d'instance**. Gardez-en au moins deux, pour ne
  pas perdre l'accès si un compte disparaît.

## Surveiller la machine

La page **Santé** marche dès l'installation. Les dépassements de seuil (disque
85 %, mémoire 85 %, processeur 85 %) remontent dans **À traiter**.

Pour recevoir une alerte sans regarder l'écran, installez
[Uptime Kuma](https://github.com/louislam/uptime-kuma) sur **une autre machine** (un
veilleur sur la machine surveillée tombe avec elle). Créez un moniteur de type `Push` pour chaque
vérification (temps réel, disque, capacité, processeur, réseau, sauvegarde), puis copiez
leurs adresses dans les variables `UPTIME_PUSH_*` de `deploy/.env`. La tâche planifiée
`supervision-heartbeat` les appelle toutes les 5 minutes tant que tout va bien, et la
sauvegarde appelle le sien après chaque sauvegarde réussie. Sans nouvelles, Uptime Kuma vous
prévient.

Si les disques du serveur sont en miroir (RAID logiciel `mdadm`), créez aussi un moniteur
pour le miroir et renseignez `UPTIME_PUSH_RAID`. Uptime Kuma vous prévient quand un disque
manque ou tombe en panne, et tant que le miroir se reconstruit. Sans cette variable, la
vérification est sautée.

Pour afficher le réseau en pourcentage, renseignez le débit de votre ligne dans
`FAUFIL_NETWORK_CAPACITY_MBPS`.

## Tâches planifiées

Le service `scheduler` les lance seul, à l'heure UTC :

| Tâche | Quand | Effet |
|---|---|---|
| Sauvegarde (service `backup`) | 03:00 | Voir [Sauvegardes](/auto-hebergement/sauvegardes) |
| `capture-instance-stats-snapshot` | Toutes les heures | Compteurs pour les courbes de la Vue d'ensemble |
| `purge-device-debug-logs` | 04:00 | Supprime les journaux de diagnostic des téléphones de plus de 30 jours |
| `purge-expired-contact-data` | 04:30 | Supprime les retours d'expérience et les invitations d'essai terminées de plus de 180 jours |
| `sweep-operation-history-retention` | 05:00 | Anonymise l'historique des Opérations closes au-delà de la durée de conservation |
| `purge-session-tombstones` | 05:30 | Nettoie les traces de sessions révoquées |
| `purge-expired-sessions` | 05:45 | Supprime les sessions expirées |
| `sweep-operations-planned-end` | Toutes les 5 minutes | Traite les Opérations arrivées à leur fin prévue |
| `supervision-heartbeat` | Toutes les 5 minutes | Seulement si `UPTIME_PUSH_*` est renseigné |

Une tâche en échec est écrite dans `./deploy/faufil logs scheduler`, une sauvegarde en
échec dans `./deploy/faufil logs backup`.
