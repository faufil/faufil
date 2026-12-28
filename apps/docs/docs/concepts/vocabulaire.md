---
sidebar_position: 1
title: Le vocabulaire Faufil
icon: book-open
description: Les mots de Faufil, et ce qu'ils veulent dire.
share_description: "Organisation, opération, moyen, équipe, dépêche : les mots utilisés dans Faufil et ce qu'ils veulent dire."
---

# Le vocabulaire Faufil

Les mots employés dans Faufil et dans cette documentation.

## Organisation

Le groupe auquel vous appartenez : association, unité, entreprise… Il rassemble des
utilisateurs, des moyens et des équipes. Une même personne peut être dans **plusieurs
organisations**, avec un rôle différent dans chacune.

Une organisation a un **palier** : gratuit, payant ou **essai**. Une organisation en essai a
une opération à la fois, qui se clôt d'elle-même 24 heures après son ouverture. Voir
[Clôture et données](/apres/cloture-et-donnees#fin-dune-opération-dessai).

## Opération

Un **déploiement** délimité dans le temps : le cadre où l'on suit les positions et où l'on
communique.

Une opération est créée par une organisation, dite **propriétaire**, et peut réunir
**plusieurs organisations**. Les **opérations d'entraînement** servent à s'exercer sans
conséquence.

## Utilisateur

Votre compte, identifié par votre **e-mail** et unique dans Faufil. Sur une opération, vous êtes
affecté à **un seul moyen à la fois**.

## Moyen

Ce qui est **suivi sur la carte** : un véhicule, un drone, un binôme à pied, un poste fixe…

Un moyen est créé pour une opération et appartient à une organisation. Il porte un
**équipage** de 0 à plusieurs personnes. Sa position combine celle de tous ses capteurs (voir
*Tracker*).

## Statut de moyen

Où en est un moyen dans la mission. Cinq statuts, dont l'organisation choisit le libellé et la
couleur :

:::reperes

- **Disponible** Libre, peut recevoir une mission.
- **En route** Objectif assigné, s'y dirige.
- **Actif** Arrivé, ou en action.
- **Indisponible** En pause, position non transmise.
- **Hors service** Inutilisable : panne, équipage indisponible.

:::

Les trois premiers s'enchaînent **automatiquement** avec la mission. Les deux derniers sont
**manuels** et retirent le moyen des missions.

## Équipe

Un regroupement de moyens **pour l'affichage**, et pour envoyer un ordre à tout le groupe d'un
coup. Elle ne donne aucun droit particulier.

## Tracker

La **source** d'une position. Trois familles :

:::reperes

- **Le téléphone** D'un équipier, avec l'App Terrain.
- **Une balise** Appartenant à l'organisation, posée sur un moyen : un appareil **Meshtastic**
  (radio LoRa) ou une balise GPS. Voir **[Balises](/app-coordination/balises)**.
- **Une source simulée** Réservée aux entraînements.

:::

## Point d'intérêt (POI)

Un **point** posé sur la carte : poste de secours, danger… Il a un **type**, avec une icône et
une couleur, et peut être marqué **dangereux**. Posé par la Coordo, ou par le terrain si
l'opération l'autorise. Voir [Points d'intérêt (POI)](/carte/poi).

## Zone

Un **polygone** sur la carte (les POI, eux, sont des points). Une zone peut être *Interdite*,
évitée par les itinéraires, ou *Information*. Voir [Zones](/carte/zones).

## Dépêche {#dispatch}

L'envoi d'un moyen vers une **destination** : un POI, ou un autre moyen en mouvement.

Un itinéraire est calculé. L'accusé de réception se fait **automatiquement** dès que l'équipage
voit la destination, et l'arrivée est détectée à moins de 50 m. Voir
[Envoyer un moyen](/pilotage/envoyer-un-moyen).

## Message

Un texte adressé à un **interlocuteur** de l'opération : tout le monde, une organisation, une
équipe ou un moyen. Chaque interlocuteur a son propre **fil**. Le fil ouvert est la cible, sans
destinataire à choisir à part.

Un message peut être marqué **urgent**. « Répondre » cite le message d'origine, sans en changer
la cible.

La Coordo voit tous les fils de son périmètre et sait, moyen par moyen, qui a lu un message
descendant. Le terrain n'écrit que dans le fil de son propre moyen, celui de son équipe, et
« Tous ».

## Historique et rejeu

Faufil garde la trace des positions et des affectations. On peut ainsi **rejouer** une
opération, voir [Rejeu](/app-coordination/apres-operation). Les positions sont **anonymisées**
automatiquement au bout d'un délai, voir [Clôture et données](/apres/cloture-et-donnees).

## Journal

La trace **immuable** des événements d'une opération, la référence pour le débriefing. Voir
[Journal et export](/apres/journal-et-export).

## Rôles

Chaque personne a un **rôle d'organisation** dans chaque organisation, et un **rôle
d'opération** (Admin, Éditeur, Membre, Acteur, Observateur) dans chaque opération où elle est.
Les deux sont indépendants.

Le **gestionnaire d'instance** exploite la plateforme elle-même, hors de toute organisation.
Qui peut faire quoi : **[Rôles](/concepts/roles-visibilite)**.
