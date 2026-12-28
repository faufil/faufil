---
sidebar_position: 4
title: Balises Meshtastic
icon: radio
description: Suivre une balise Meshtastic sans téléphone.
share_description: "Suivre un moyen avec une balise Meshtastic de l'organisation. L'écran est masqué par défaut."
---

# Balises Meshtastic (trackers d'organisation)

:::caution Fonctionnalité en chantier
Cet écran est aujourd'hui **masqué par défaut** dans la navigation : c'est un chantier en cours,
pas encore proposé à l'ensemble des organisations. Si vous en avez besoin, demandez à votre
contact Faufil de l'activer sur votre compte.
:::

Une **balise** est un tracker matériel durable, qui **appartient à l'Organisation**, pas à une
personne. Aujourd'hui, c'est un appareil **Meshtastic** (radio LoRa).

Elle se pose sur ou dans un Moyen et alimente sa position sur la carte, comme le téléphone d'un
équipier, mais rattachée **directement au Moyen**. Voir le concept dans le
[vocabulaire](/concepts/vocabulaire) (*Tracker*).

## Le registre « Mes balises »

Dans le menu de l'Organisation, **Matériel › Balises**. Un **Admin** ou un **Éditeur** de
l'Organisation y gère le parc.

[La page Balises : trois balises avec leur identifiant de nœud, leur dernière réception, leur batterie et leur statut Actif, En retard ou Perdu de vue](/img/captures/fr/coordination/balises.webp "Dans le menu, Balises porte l'étiquette Expérimental : seuls les comptes expérimentaux la voient.")

1. **Enregistrez une balise.**\
   **Enregistrer une balise**, puis le **Nom**, l'**Identifiant du nœud** (`nodeId`
   Meshtastic) et le **Mode** : **Privé (chiffré)** ou **Public (non chiffré)**.
2. **Liez-la à un Moyen.**\
   **Affectations**, puis **Lier** : choisissez une Opération de l'Organisation, puis un
   Moyen.
3. **Déliez-la à la fin.**\
   **Délier** termine l'affectation en cours.

:::reperes[Sur chaque balise]

- **Le statut** Voir [plus bas](#statut-et-fraîcheur-dune-balise).
- **« non chiffré »** Un badge ⚠️ quand elle est en mode public.
- **La santé** La dernière réception et le niveau de **batterie**, ou « Jamais vue ».
- **Les affectations** L'historique de ses liens à des Moyens.

:::

Une balise est liée à un Moyen **pour la durée d'une Opération**, puis reste réassignable. Son
historique d'affectations est la succession de ces liens.

## Statut et fraîcheur d'une balise

Le statut est calculé côté serveur d'après la **dernière réception**, pas d'après l'âge du point
GPS.

:::reperes

- **🟢 Actif** Émet normalement.
- **⏱️ En retard** Silence au-delà du seuil d'avertissement.
- **📵 Perdu de vue** Silence prolongé, ou jamais émis.
- **🔋 Batterie faible** Sous le seuil de batterie.

:::

Les seuils (retard, silence, batterie faible) sont réglés côté serveur par l'administrateur de
l'instance.

## Privé vs public

Une balise LoRa n'envoie pas sa position directement au serveur : une **passerelle** la relaie,
et le serveur trouve le Moyen lié à son `nodeId`.

:::reperes

- **Privé (recommandé)** Un canal **chiffré** propre à l'Opération. Un **nœud récepteur branché
  en USB** au poste App Coordination déchiffre, et l'App Coordination pousse les positions à
  l'API. Marche en cloud **comme en off-grid**. Les positions ne passent par aucun broker
  public, qui verrait leurs métadonnées.
- **Public** Un canal **ouvert, position en clair**, reçu par un broker public
  (`mqtt.meshtastic.org`). Signalé « ⚠️ non chiffré ». À réserver au démarrage rapide sans
  matériel récepteur, en connaissance de cause.

:::

Dans les deux cas, la position finit au même endroit : la position du Moyen sur la carte et dans
l'historique.

:::caution Mise en service et réception : à venir
La **mise en service assistée** (un assistant Web Serial qui configure le canal chiffré sur la
balise) et le **pont série de réception** au poste App Coordination sont **en cours de
finalisation**, et pas encore branchés sur le matériel. Le **registre ci-dessus marche déjà**.
Ces flux demanderont un navigateur **Chromium** (API Web Serial). Cette page sera complétée dès
leur mise à disposition.
:::
