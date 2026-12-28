---
title: Rôles
slug: /concepts/roles-visibilite
sidebar_position: 4
icon: key-round
description: Ce que chacun peut voir et faire.
gestes: true
hide_table_of_contents: true
share_title: "Rôles et droits"
share_description: "Ce que chaque rôle permet de voir et de faire, dans une organisation et dans une opération."
---

# Rôles

## À quoi ça sert

Les rôles décident de ce que chacun voit et fait. Il existe deux rôles indépendants :

:::cartes

- **Le Rôle d'organisation** Votre place durable dans une Organisation : Admin, Éditeur ou
  Membre.
- **Le Rôle d'opération** Votre fonction dans une Opération précise : Admin, Éditeur, Membre,
  Acteur ou Observateur.

:::

Le second ne découle jamais du premier. Être Admin de votre Organisation ne donne aucun droit sur
une Opération : il vous faut un Rôle d'opération.

Un Membre de l'Organisation peut être Admin d'une Opération, et un Admin de l'Organisation n'être
qu'Observateur d'une autre.

Les surnoms du terrain (Coordo, chef d'équipe, équipier) désignent ces mêmes rôles. Ce ne sont
pas des rôles en plus. Une Équipe ne donne aucun droit.

## Côté coordination

::groupe[Dans une Opération]

### :icone[key-round] Régler le Rôle d'opération {#rôle-dopération}

Un par personne et par Opération : sa fonction dans cette Opération.

1. Ouvrez **Paramètres › Participants**, onglet **Personnes**.
2. Sur la ligne de la personne, ouvrez la liste de la colonne **Rôle**.
3. Choisissez Admin, Éditeur, Membre, Acteur ou Observateur.

[L'onglet Personnes des Participants : un Admin, un Éditeur, puis des Membres avec leur Moyen](/img/captures/fr/coordination/participants.webp)

**Exemple.** Bastien Oller passe Éditeur pour gérer les Moyens de son Organisation.

Donner le rôle Admin, ou quitter le vôtre, demande une confirmation. **Enregistré** s'affiche
ensuite sur la ligne.

Une Opération garde toujours au moins un Admin. Si vous êtes le seul, les autres rôles et
**Retirer** sont inactifs : donnez d'abord le rôle Admin à une autre personne. Un Agent ne compte
pas comme Admin.

Un Éditeur ne peut changer que les personnes de son Organisation : sur les autres lignes, le rôle
s'affiche sans liste ni menu **⋯**. Un Membre voit les rôles sans pouvoir les changer.

La colonne **Organisation** n'apparaît que si les Participants viennent de plusieurs
Organisations.

:::details

L'Acteur a exactement les droits du Membre, sans accès à l'App Coordination.

| Peut… | Admin | Éditeur | Membre, Acteur | Observateur |
|---|:--:|:--:|:--:|:--:|
| Voir la carte, les Moyens, les positions, les POI et les Zones | ✅ | ✅ | ✅ | ✅ |
| Créer un POI | ✅ | ✅ | si l'Opération le permet | non |
| Créer une Zone, dessiner et importer des calques | ✅ | ✅ | non | non |
| Créer et gérer Moyens, Équipes et affectations | toutes Organisations | son Organisation | non | non |
| Envoyer un Moyen vers un POI, préparer les tournées | tous les Moyens | tous les Moyens | le sien : retirer un point et passer au suivant toujours ; envoyer, ajouter un point et réorganiser si l'Opération le permet | non |
| Écrire un message | tous les fils | fils de son Organisation, jamais « Tous » | fils de son Moyen, de son Équipe, et « Tous » | non |
| Lire les messages | toute l'Opération | « Tous » et les fils de son Organisation | ses trois fils, et les messages à son Organisation | « Tous » et les fils de son Organisation |
| Changer le statut de son propre Moyen | ✅ | ✅ | ✅ | non |
| Envoyer un SOS, partir en solo | ✅ | ✅ | ✅ | non |
| Choisir les Responsables d'alerte | ✅ | ✅ | non | non |
| Voir toutes les Alertes | ✅ | ✅ | si Responsable d'alerte | non |
| Écrire au Journal, l'exporter | ✅ | ✅ | non | non |
| Rejeu² | ✅ | ✅ | ✅ | non |
| Inviter, créer un QR code | ✅ | son Organisation, jamais Admin | non | non |
| Changer le rôle d'un participant | ✅ | son Organisation, jamais un Admin | non | non |
| Modifier l'Opération : nom, avancement, Autorisations, SOS et solo, suppression | ✅ | non | non | non |
| Créer un lien public | entraînement seulement | non | non | non |

² Fonction en chantier, masquée par défaut. Voir [Rejeu](/app-coordination/apres-operation).

Quelques précisions :

- **Admin d'opération** : autorité sur toute l'Opération, toutes Organisations confondues. Seul à
  modifier l'Opération elle-même.
- **Éditeur** : les gestes d'un Admin, bornés à sa propre Organisation. Il envoie pourtant les
  Moyens de toutes les Organisations vers un POI.
- **Observateur** : voit la carte et les panneaux, n'écrit rien. Sans Organisation de rattachement,
  un Observateur ne lit que le fil « Tous ».
- **Écrire depuis le terrain** suppose d'être à bord d'un Moyen, et que l'Opération autorise les
  réponses du terrain (**Paramètres › Autorisations**).

:::

### :icone[log-in] Se donner un rôle dans une Opération {#se-donner-un-rôle-dans-une-opération}

Pour un Admin ou un Éditeur de l'Organisation qui n'y participe pas encore.

1. Dans le menu de l'Organisation, ouvrez **Opérations**.
2. Sur la ligne de l'Opération, cliquez sur **Rejoindre**.
3. Choisissez votre rôle. L'Opération s'ouvre.

[La page Opérations de l'Organisation, avec la colonne Votre rôle](/img/captures/fr/coordination/liste-des-operations.webp)

**Exemple.** Claire Vernet, Admin de l'Association, rejoint « Exercice de printemps, Justin »
comme Admin.

:::details

Un Admin ou un Éditeur d'Organisation peut se donner lui-même un Rôle d'opération : jusqu'à Admin
si son Organisation est propriétaire de l'Opération, jusqu'à Éditeur si elle y participe.

La page **Opérations** de l'Organisation montre toutes ses Opérations à tous ses Membres, mais il
faut un Rôle d'opération pour en ouvrir une. Sans ce rôle, un Membre de l'Organisation voit
**Vous n'y participez pas** à la place du bouton **Ouvrir**. Un Admin ou un Éditeur de
l'Organisation voit **Rejoindre** : il choisit son rôle, puis l'Opération s'ouvre.

:::

### :icone[link] Créer un lien public {#lien-public}

Un lien en lecture seule, sans compte, pour montrer une Opération d'entraînement à un visiteur.

1. Ouvrez **Paramètres › Participants**, onglet **Invitations et QR codes**.
2. Sous **Liens de démonstration**, cliquez sur **Créer un lien** et donnez le **Nom du
   prospect**.
3. Cliquez sur **Copier le lien**, puis envoyez-le.

[Un lien de démonstration, Mairie du village, ouvert 6 fois, avec Copier le lien, Changer la serrure et Couper](/img/captures/fr/coordination/lien-public.webp)

**Exemple.** La mairie du village reçoit un lien vers « Exercice de printemps, Justin ».

:::details

Seul un Admin d'opération peut créer un lien public. Il n'existe que pour une Opération
d'entraînement. Pour une Opération réelle, une vue anonymisée est prévue, pas encore disponible.
**Couper** coupe le lien à tout moment. **Changer la serrure** remplace le lien : l'ancien cesse
de marcher aussitôt.

Le visiteur voit ce que voit un Observateur de l'Organisation propriétaire : la carte, les
Moyens et leurs positions, les POI, les Zones, les [calques](/carte/calques) affichés par
défaut, le fil « Tous » et les fils de l'Organisation propriétaire. Il ne voit ni la liste des
Alertes, ni les Sorties en solo en cours, ni le Rejeu.

[La vue d'un lien de démonstration : la liste des Moyens par Équipe, la carte et le calque Circuits de veille, sans le bouton Modifier](/img/captures/fr/coordination/vue-du-lien-public.webp)

Si votre session est déjà ouverte dans le navigateur :

- vous participez à l'Opération : le lien s'ouvre avec votre compte, et vous voyez ce que votre
  rôle permet, pas ce que voit le visiteur ;
- vous n'y participez pas : le lien ne s'ouvre pas, et l'écran **Ouvrez ce lien en navigation
  privée** s'affiche.

Dans les deux cas, ouvrez-le en navigation privée pour voir ce que voit le visiteur.

:::

::groupe[Dans l'Organisation]

### :icone[building-complex] Régler le Rôle d'organisation {#rôle-dorganisation}

Un par personne et par Organisation : Admin, Éditeur ou Membre.

1. Dans le menu de l'Organisation, ouvrez **Personnes**.
2. Sur la ligne de la personne, changez son **Rôle**.

[Le menu de l'Organisation : votre rôle sous son nom, et l'entrée Personnes](/img/captures/fr/coordination/liste-des-operations.webp)

**Exemple.** Simon Roche passe Éditeur de l'Association pour créer les Opérations de l'été.

:::details

| Peut… | Admin | Éditeur | Membre |
|---|:--:|:--:|:--:|
| Voir l'Organisation, ses Opérations, ses catalogues et ses balises | ✅ | ✅ | ✅ |
| Créer une Opération | ✅ | ✅ | non |
| Inviter dans l'Organisation | ✅ | ✅, jamais un Admin | non |
| Changer le rôle d'une personne, la retirer | ✅ | non | non |
| Modifier le nom, le sigle, le logo, les types et les statuts | ✅ | ✅ | non |
| Gérer le registre des balises¹ | ✅ | ✅ | lecture seule |
| Gérer les calques de référence | ✅ | non | non |
| Régler la conservation des données, supprimer l'Organisation | ✅ | non | non |
| Ajouter un agent | ✅ | non | non |

Une Organisation garde toujours au moins un Admin : le dernier ne peut être ni rétrogradé ni
retiré.

¹ Fonction en chantier, masquée par défaut. Voir [Balises Meshtastic](/app-coordination/balises).

:::

### :icone[server] Administrer l'instance :pastille[Auto-hébergement] {#gestionnaire-dinstance}

Réservé au Gestionnaire d'instance, un rôle de plateforme séparé des deux autres.

1. Ouvrez votre menu de compte.
2. Choisissez **Administration**.

[La Vue d'ensemble de l'administration d'instance](/img/captures/fr/coordination/instance-vue-d-ensemble.webp)

**Exemple.** Le Gestionnaire d'instance du serveur de l'association voit qui a envoyé un retour.

:::details

Ce rôle ouvre l'administration de l'instance : comptes, Organisations, retours des utilisateurs,
agents. Il lit à travers toutes les Organisations, mais n'agit dans une Opération qu'avec un
Rôle d'opération. Un Admin d'Organisation n'est pas Gestionnaire d'instance, sauf attribution
séparée. Voir [Administration d'instance](/app-coordination/administration-instance).

:::

## Côté terrain

### :icone[user] Voir son rôle {#voir-son-rôle}

Votre Rôle d'opération s'affiche dans l'onglet **Plus**.

1. Touchez l'onglet **Plus**.
2. Lisez la ligne **Rôle d'Opération** de la carte **Compte**.

[La carte Compte de l'onglet Plus : Nina Sabatier, Rôle d'Opération Membre](/img/captures/fr/terrain/photo-de-profil.webp)

**Exemple.** Nina Sabatier est Membre de « Veille du massif, Glandasse ».

:::details

L'App Terrain s'ouvre avec tous les rôles. Un **Acteur** n'utilise qu'elle : c'est le rôle d'un
renfort ponctuel qui rejoint par QR code, voir [Inviter](/equipe/inviter). Il garde ce rôle tant
qu'un Admin ou un Éditeur ne le change pas.

Dans **Messages**, un Membre ou un Acteur a trois onglets : **Coordinateur** (le fil de son
Moyen), **Mon équipe** et **Tous**. Les messages adressés à son Organisation apparaissent dans
**Tous**, marqués du nom de l'Organisation.

:::

## Limites et problèmes fréquents

- **Pas de mode invisible.** Aucun réglage ne masque votre position aux autres participants.
  Seule la Pause la coupe, voir [Statuts et pause](/equipe/statuts-et-pause).
- **Un Acteur ouvre quand même l'App Coordination.** C'est le cas s'il est, ailleurs, Admin,
  Éditeur, Membre ou Observateur d'une Opération, Admin ou Éditeur d'une Organisation, ou
  Gestionnaire d'instance. L'accès se décide par compte, pas par Opération.
- **Être Membre d'une Organisation n'ouvre pas l'App Coordination.** Il faut un des rôles cités
  juste au-dessus.
- **Scanner un QR code remplace votre rôle.** Même par un rôle plus faible.
- **Un Éditeur ne peut pas changer les Autorisations.** Dans les **Paramètres**, il voit ces
  réglages sans pouvoir les modifier : un bandeau indique « Lecture seule ».
- **Pas d'emprunt d'identité.** Un Gestionnaire d'instance ne voit pas l'application comme un
  autre utilisateur.
