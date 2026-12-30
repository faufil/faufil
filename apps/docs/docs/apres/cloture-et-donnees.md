---
title: Clôture et données
sidebar_position: 2
app: true
icon: archive
description: Ce qui s'arrête et ce qui est gardé.
share_title: "Clôturer une opération"
share_description: "Ce que la clôture arrête, ce qui reste lisible et combien de temps les données sont gardées."
gestes: true
hide_table_of_contents: true
---

# Clôture et données

## À quoi ça sert

:::cartes

- **Préparation** L'Opération se prépare : Moyens, POI, invitations. Faufil ne garde aucune
  position du terrain. La Coordination peut placer un Moyen à la main.
- **Ouverte** Le terrain envoie ses positions. Seules celles relevées après l'ouverture sont
  gardées.
- **Clôturée** Le suivi de position du terrain s'arrête. La carte, le
  [Journal](/apres/journal-et-export), les messages et le [Rejeu](/app-coordination/apres-operation)
  restent lisibles.

:::

Après la clôture, les positions restent nominatives pendant une durée de conservation, puis
Faufil les anonymise de lui-même.

## Activer

Seul un Admin de l'Opération clôture, rouvre ou supprime une Opération.

Dans les **Paramètres** de l'Opération, un Admin change **Général**, **Zone et itinéraires**,
**Autorisations** et **SOS et solo**. Un Admin ou un Éditeur change **Moyens et équipes**, les
Types et les Responsables d'alerte de **SOS et solo**.

Les autres lisent les valeurs, sans champ, sous une ligne qui dit qui les change, par exemple
« Lecture seule. Seuls les Admin et Éditeurs changent ces réglages. »

La durée de conservation se règle dans le menu de l'Organisation, **Réglages**, ligne
**Anonymiser après la clôture** : 30, 90 ou 180 jours, 1 an, 2 ans, ou **Autre durée**, de 1 à
3 650 jours. Par défaut, 180 jours.

Le réglage est réservé à l'Admin de l'Organisation, et ne vaut que pour les Opérations dont elle
est propriétaire.

Une durée plus longue s'enregistre tout de suite. Une durée plus courte demande une confirmation,
qui donne le nombre d'Opérations clôturées qui seront anonymisées la nuit suivante. **Garder** ne
change rien.

### Conservation et anonymisation

Chaque nuit, Faufil anonymise les Opérations clôturées depuis plus longtemps que la durée de
conservation :

- les positions et l'historique des affectations perdent le nom de la personne. Le Moyen, son
  équipe et les positions restent ;
- les messages perdent leur auteur, qui s'affiche « Nom retiré ». Le texte, le fil et le Moyen de
  l'auteur restent. Les accusés de lecture sont supprimés, et aucun message ne redevient non lu ;
- les Alertes et les Sorties en solo perdent les personnes : celle qui était concernée, celle qui
  a pris en charge, levé ou terminé. La cause, les heures et la position restent ;
- les entrées automatiques du Journal perdent leur auteur. Dans leur texte, le nom et l'e-mail
  des participants deviennent « Nom retiré » ;
- un Moyen temporaire, créé sous le nom de la personne, devient « Moyen temporaire 1 »,
  « Moyen temporaire 2 », etc. ;
- les photos et les PDF des Messages sont retirés, et le fichier quitte le serveur dans l'heure.

Restent nominatifs : les entrées manuelles du Journal, qui gardent leur auteur pour toujours, et
un nom écrit dans le texte d'un message. Un ancien nom, changé depuis dans le profil, peut rester
dans le Journal.

## Côté coordination

::groupe[Fermer]

### :icone[archive] Clôturer {#clôturer}

La clôture arrête le suivi de position du terrain, le SOS et les tournées. Seul un Admin de
l'Opération la clôture : un Éditeur lit l'état dans l'en-tête et la carte **Avancement**, sans
bouton.

1. Dans l'en-tête de l'Opération, cliquez sur le statut puis sur **Clôturer l'Opération**. Ou,
   dans **Paramètres › Général**, carte **Avancement**, cliquez sur **Clôturer l'opération**.
2. La fenêtre nomme les Moyens en Sortie en solo et les Alertes encore ouvertes. Confirmez avec
   **Clôturer**.

[La fenêtre Clôturer l'Opération ? avec les Sorties en solo que la clôture va terminer, Annuler et Clôturer](/img/captures/fr/coordination/cloturer.webp)

**Exemple.** Le soir du 24 octobre, la Veille d'automne passe à **Clôturée**. Le Journal note le
changement, avec votre nom.

:::details

#### Ce qui s'arrête {#ce-qui-sarrête}

- **Les positions.** Le serveur refuse toute position captée après la clôture. Une position
  captée avant, mais reçue après (un téléphone resté sans réseau), est gardée.
- **Le SOS et la Sortie en solo.** Le bouton **SOS** et **Partir en solo** disparaissent du
  terrain, et le serveur refuse d'en ouvrir.
- **Les Sorties en solo en cours.** Elles se terminent, et le Journal le note. Leurs Alertes de
  doute sont closes, un SOS reste ouvert. Le téléphone affiche « Sortie terminée : l'Opération
  est clôturée » et ses rappels s'arrêtent. Une clôture automatique fait de même, et rouvrir
  l'Opération ne relance pas la Sortie.
- **Les tournées.** Leurs points sont retirés, et l'onglet de routage disparaît.
- **Le Périmètre** ne se modifie plus.
- **Les Paramètres** passent en lecture seule pour tout le monde. Une ligne en haut dit
  « Opération clôturée le … Les réglages sont en lecture seule. »
- **Les liens.** Un lien de participation ne fait plus entrer personne. Le lien public affiche
  « Cette Opération est terminée ».

#### Ce qui reste possible {#ce-qui-reste-possible}

Le reste n'est pas bloqué par la clôture : écrire des messages, créer ou modifier des POI et des
Zones, inviter, écrire au Journal et l'exporter, prendre en charge ou clore une Alerte déjà
ouverte. Dans les Paramètres, restent possibles, pour les mêmes rôles : rouvrir, exporter,
supprimer, changer un rôle, ajouter ou retirer un Participant.

:::

### :icone[rotate-ccw-clock] Rouvrir {#rouvrir}

Le serveur accepte de nouveau les positions, sans autre geste.

1. En haut des **Paramètres**, sur la ligne « Opération clôturée le … », cliquez sur **Rouvrir
   l'Opération**.
2. Confirmez avec **Rouvrir**. Les réglages redeviennent modifiables, sans recharger la page.

[Les Paramètres d'une Opération clôturée : la ligne « Opération clôturée le … », avec Rouvrir l'Opération](/img/captures/fr/coordination/operation-cloturee.webp)

**Exemple.** La Veille d'automne, clôturée le 24 octobre, est rouverte pour une dernière
patrouille.

:::details

Les tournées retirées à la clôture ne reviennent pas. Rouvrir remet à zéro la durée de
conservation : elle repart de la prochaine clôture.

:::

### :icone[triangle-alert] Supprimer l'opération {#supprimer-lopération}

La suppression efface l'Opération et tout ce qu'elle contient, Journal compris, sans retour
possible et sans laisser de trace.

1. Exportez ce que vous devez garder : le Journal, voir
   [Exporter le Journal](/apres/journal-et-export#exporter), et les données, voir
   [Exporter les données de l'Opération](/apres/journal-et-export#exporter-les-donnees).
2. Dans **Paramètres › Général**, sur la ligne **Supprimer l'opération**, cliquez sur
   **Supprimer…**. La fenêtre liste ce qui sera effacé : les Moyens et leurs traces, les POI,
   Zones et calques, les messages et leurs pièces jointes, le Journal.
3. Pour exporter à ce moment, cliquez sur **Exporter avant de supprimer**. **Annuler** ramène
   à la suppression.
4. Recopiez le nom de l'Opération, puis cliquez sur **Supprimer définitivement**. Le bouton
   reste inactif tant que le nom recopié diffère.

[La fenêtre Exporter les données, à ouvrir avant de supprimer : traces, POI, Zones, positions, Affectations et Dépêches](/img/captures/fr/coordination/exporter-l-operation.webp)

**Exemple.** Une Opération créée pour un essai de formation, sans rien à garder, est supprimée.

:::details

Le zip des données reprend les traces, les POI, les Zones, les positions, les Affectations et les
Dépêches. Les messages, les statuts et le Journal sont dans l'export du Journal.

:::

::groupe[Opération d'essai]

### :icone[timer] Suivre la fin d'un essai {#fin-dune-opération-dessai}

Une Opération d'essai se clôt d'elle-même 24 heures après sa première ouverture.

1. Lisez la fin prévue et le temps restant dans l'en-tête.
2. Dans la dernière heure, prévenez l'équipe et exportez avec **Exporter les données**.

[L'en-tête d'une Opération d'essai : l'étiquette Essai, et « Fin demain à 15:03, reste 21 h 13 min »](/img/captures/fr/coordination/essai-24h.webp)

**Exemple.** « Fin demain à 15:03, reste 21 h 13 min » à côté du statut **Ouverte**.

:::details

Une Organisation en essai a une Opération à la fois, avec 25 participants au plus, sans
compter les Observateurs. L'en-tête porte l'étiquette **Essai** à côté du nom de l'Organisation.

La fenêtre **Ouvrir l'Opération ?** donne l'heure de fin, et trois lignes pour vérifier la
préparation : le nombre de Moyens, les personnes qui ont rejoint sur celles invitées, et si la
zone de la carte hors ligne est définie. Elles ne bloquent pas l'ouverture.

[Le bandeau orange de la dernière heure : « Clôture automatique à 18:39 », avec Exporter les données](/img/captures/fr/coordination/essai-derniere-heure.webp)

Dans la dernière heure, le texte de l'en-tête passe en orange et un bandeau s'affiche dessous :
« Clôture automatique à 14:30. Prévenez votre équipe : les positions ne seront plus reçues. »
Un Admin ou un Éditeur y trouve **Exporter les données**, qui ouvre la même fenêtre que
**Paramètres › Général**.

À l'heure prévue, la clôture se fait comme une clôture à la main, au plus 5 minutes après.
L'écran ouvert passe à l'état clôturé sans recharger la page, et le bandeau dit « L'Opération
est clôturée. Vous pouvez la relire, ou en créer une autre. » **Voir la suite** mène à la page
Opérations de l'Organisation. Une Opération d'essai clôturée ne se rouvre pas.

Tant qu'une Opération est ouverte ou en préparation, **Créer une opération** ouvre une fenêtre
qui l'explique. Un Admin de l'Opération y clôture l'Opération ouverte, ou supprime celle en
préparation, puis crée la suivante. L'Organisation en crée autant qu'elle veut, l'une
après l'autre.

L'Organisation d'essai est supprimée 180 jours après sa dernière clôture, sauf si un
gestionnaire d'instance change son palier.

:::

## Côté terrain

À la clôture, le téléphone arrête le suivi et sa notification de mission. Le bandeau d'état
affiche **Opération clôturée**, « Suivi arrêté ».

L'app reste dans l'Opération : la carte, **Moi** et **Messages** restent ouverts, et vous pouvez
encore écrire ou poser un POI si l'Opération le permet.

**Sortir de l'Opération**, dans l'onglet **Plus**, vous en fait sortir. Une Opération clôturée
n'apparaît plus ensuite dans la liste des Opérations.

## Sans réseau

- **Un téléphone sans réseau au moment de la clôture continue de capter des positions.** Au
  retour du réseau, le serveur garde celles d'avant la clôture et refuse les autres.

## Limites et problèmes fréquents

- **Le téléphone n'apprend pas la clôture sur le moment.** Il la voit à sa prochaine mise à jour
  de l'Opération, par exemple au retour de l'app au premier plan. Les positions d'après la
  clôture sont refusées dans tous les cas.
- **Le suivi ne reprend pas toujours seul après une réouverture.** Si le Moyen n'avance plus sur
  la carte, demandez au terrain de rouvrir l'app, ou de rejoindre de nouveau l'Opération.
- **Une Sortie en solo en cours à la clôture ne déclenche plus d'Alerte.** Ni check-in manqué,
  ni signal perdu.
- **La clôture automatique d'une Opération d'essai ne retire pas les points des tournées.** Et
  son entrée manque au panneau du Journal (elle figure dans l'export).
- **Une Opération d'essai encore en Préparation n'a pas de fin prévue.** Elle ne se clôt pas
  seule.
