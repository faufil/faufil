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
pas encore proposé à l'ensemble des organisations. Un Gestionnaire d'instance le voit toujours. Si
vous en avez besoin sur faufil.app, écrivez à [hello@faufil.org](mailto:hello@faufil.org).
:::

Une **balise** est un tracker matériel durable, qui **appartient à l'Organisation**, pas à une
personne. Aujourd'hui, c'est un appareil **Meshtastic** (radio LoRa).

Elle se pose sur ou dans un Moyen et alimente sa position sur la carte, comme le téléphone d'un
équipier, mais rattachée **directement au Moyen**. Voir le concept dans le
[vocabulaire](/concepts/vocabulaire) (*Tracker*).

Pour les autres appareils, voir [Trackers compatibles](/app-coordination/trackers-compatibles).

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

## Votre propre serveur Traccar

[Traccar](https://www.traccar.org) est un serveur libre qui lit les protocoles de nombreux
boîtiers GPS du commerce. Si votre Organisation fait déjà tourner son Traccar, un Connecteur de
type **Traccar** lui fait envoyer chaque position à Faufil. Le Moyen est trouvé par
l'identifiant du boîtier dans Traccar (`uniqueId`, souvent son IMEI).

Sans Traccar à vous, le type **Balises GPS**, en préparation, s'en chargera : faufil.app héberge
un Traccar, et une instance auto-hébergée peut activer celui fourni avec Faufil.

:::caution Pas encore essayé avec un vrai boîtier
Ce branchement a été essayé avec un vrai serveur Traccar et des positions simulées, pas encore
avec un boîtier GPS.

La page « Connecteurs » de l'App Coordination n'est pas encore disponible : ce branchement ne
s'utilise pas encore depuis l'app.
:::

1. **Créez le Connecteur Traccar** et copiez sa clé `fck_…`. Elle n'est affichée qu'une fois.
2. **Ajoutez ces réglages** au fichier `traccar.xml` de votre serveur, puis redémarrez-le :

   ```xml
   <entry key='forward.type'>json</entry>
   <entry key='forward.url'>https://api.faufil.app/v1/readings</entry>
   <entry key='forward.header'>Authorization: Bearer fck_…</entry>
   <entry key='forward.retry.enable'>true</entry>
   <entry key='forward.retry.count'>15</entry>
   ```

   Sur une instance auto-hébergée, remplacez `api.faufil.app` par l'adresse de son API.
3. **Inscrivez chaque boîtier** dans le Connecteur avec son identifiant Traccar, puis liez-le à
   un Moyen. Son rythme d'envoi est prérempli à 5 minutes : mettez celui réglé sur le boîtier.

:::reperes[Renvois et limites]

- **Les nouvelles tentatives** Traccar ne renvoie pas une position refusée tant que
  `forward.retry.enable` n'est pas à `true`. Avec 15 essais, il insiste environ 55 minutes,
  contre 2 minutes par défaut. Une position renvoyée deux fois n'est gardée qu'une fois.
- **Les positions en attente** Traccar les garde en mémoire : un redémarrage de Traccar les
  perd. Elles ne tiennent aussi que tant que le boîtier reste connecté. Sur un Teltonika, réglez
  « Open Link Timeout » pour garder la connexion ouverte.
- **Ce qui arrive** La position, la vitesse, le cap, la précision quand le boîtier la donne et
  la batterie en %. Une position que Traccar marque invalide ou périmée est ignorée.
- **Ce qui n'est pas gardé** Le téléphone et le contact saisis dans Traccar pour le boîtier.
- **La 2G s'arrête en France** Avant d'acheter un boîtier, vérifiez qu'il marche en 4G.

:::
