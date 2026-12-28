---
title: Mesurer sur la carte
sidebar_position: 5
icon: ruler
description: Mesurer une distance, voir les distances et les temps de trajet entre les Moyens, et qui arrive en premier.
pastilles: [App Coordination]
gestes: true
hide_table_of_contents: true
share_title: "Mesurer une distance sur la carte"
share_description: "Mesurer sur la carte de l'opération la distance entre des points, des Moyens et des POI, et voir le Moyen le plus proche de chacun."
---

# Mesurer sur la carte

## À quoi ça sert

[Le panneau Mesurer ouvert sur la carte : 2,0 km de la Citerne de Laval au Binôme Laval](/img/captures/fr/coordination/mesurer-distance.webp "Chaque tronçon a sa distance, sur la carte et dans la liste.")

Le bouton **Mesurer** de la carte donne la distance entre plusieurs points, Moyens ou POI, sans
quitter **Pilotage**. Rien n'est enregistré ni envoyé : la mesure disparaît quand vous fermez le
panneau.

## Côté coordination

**Mesurer** est à droite de **Calques**, en haut de la carte. Il est proposé à tous les rôles sauf
l'Observateur, tant que l'Opération est ouverte.

### :icone[ruler] Mesurer une distance {#mesurer-une-distance}

La distance à vol d'oiseau, point par point.

1. Cliquez sur **Mesurer**, en haut de la carte.
2. Cliquez sur la carte pour poser un point, ou sur un Moyen ou un POI pour partir de lui.
3. Ajoutez autant de points que nécessaire. Le total s'affiche en haut du panneau.

[Trois points mesurés à vol d'oiseau, de la Citerne de Laval au Binôme Laval](/img/captures/fr/coordination/mesurer-distance.webp)

**Exemple.** De la Citerne de Laval au Binôme Laval, en passant par un col : 2,0 km.

:::details

Un clic sur un Moyen ou un POI ne le sélectionne pas et n'ouvre pas sa fiche : il pose un point
à sa place, avec son nom dans la liste. Si le Moyen se déplace, la mesure le suit.

**Dernier point** retire le dernier point posé, **Effacer** les retire tous. Échap ferme d'abord
un menu ouvert, puis le panneau. Fermer le panneau efface la mesure.

Ouvrir le dessin d'une Zone, d'un calque ou du Périmètre ferme **Mesurer**, et l'inverse. En 3D,
la carte se met à plat tant que le panneau est ouvert.

:::

### :icone[footprints] Mesurer à pied ou en véhicule {#mesurer-a-pied-ou-en-vehicule}

La distance et la durée par les chemins et les routes.

1. Dans le panneau **Mesurer**, choisissez **À pied** ou **En véhicule**.
2. Posez vos points comme à vol d'oiseau. Les points déjà posés restent.

[À pied : 3,3 km et 55 min par le sentier, de la Citerne de Laval au Binôme Laval](/img/captures/fr/coordination/mesurer-a-pied.webp)

**Exemple.** À pied, de la Citerne de Laval au Binôme Laval par le sentier : 3,3 km, 55 min.

:::details

Le trajet évite les Zones Interdite actives et les POI dangereux, comme l'itinéraire d'une
Dépêche. À pied, la pente compte dans la durée.

Un tronçon sans chemin est tracé en pointillés gris, avec **Aucun chemin**. Le total commence
alors par **Au moins** : il compte ce tronçon à vol d'oiseau.

:::

### :icone[waypoints] Voir le moyen le plus proche de chacun {#entre-moyens}

Les distances ou les temps de trajet entre tous les Moyens de la carte.

1. Dans le panneau **Mesurer**, ouvrez l'onglet **Entre moyens**.
2. Choisissez **Vol d'oiseau** ou **Temps de trajet**.
3. Survolez un Moyen, sur la carte, dans Pilotage ou dans la liste du panneau, pour ne voir que ses traits.

[Entre moyens, à vol d'oiseau : un trait vers le plus proche de chaque Moyen, avec sa distance](/img/captures/fr/coordination/mesurer-entre-moyens.webp)

**Exemple.** Le Binôme Laval et le Drone de veille sont à 418 m l'un de l'autre : chacun est le plus
proche de l'autre.

:::details

Un trait fin relie chaque paire de Moyens. Le trait vers le plus proche de chacun est épais et
porte sa valeur. La liste donne, pour chaque Moyen, son plus proche et la valeur, du plus proche au
plus loin.

Seuls comptent les Moyens affichés sur la carte avec une position, filtres de Pilotage compris. Un
Moyen Hors service n'est pas compté. Une valeur grise vient d'une position qui n'est plus à jour :
son infobulle dit depuis quand le Moyen n'a pas été vu.

En **Temps de trajet**, les traits restent droits et portent la durée. Chaque Moyen compte avec son
propre profil : la durée de A vers B peut différer de celle de B vers A. Un drone ou un bateau n'a
que le vol d'oiseau : la liste affiche **Pas d'itinéraire**. Les valeurs se recalculent quand un
Moyen a bougé de plus de 50 m à pied ou de 200 m en véhicule, au plus toutes les 30 secondes
(toutes les minutes au-delà de 30 Moyens). Pendant le calcul, les anciennes valeurs restent.

[Entre moyens, en temps de trajet : 4 min du 4x4 Die au Guet Pas de Bret](/img/captures/fr/coordination/mesurer-temps-de-trajet.webp)

:::

### :icone[flag] Voir qui arrive en premier {#qui-arrive-en-premier}

Le temps de trajet de chaque Moyen vers un même endroit, du plus rapide au plus lent.

1. Dans l'onglet **Entre moyens**, choisissez la cible dans **Vers** : **Point sur la carte**, un
   POI ou un Moyen.
2. Avec **Point sur la carte**, cliquez sur la carte pour placer le point. Un nouveau clic le
   déplace.
3. Choisissez **Temps de trajet** ou **Vol d'oiseau**.

[Entre moyens, vers la Fumée aperçue, bois de Laval : chaque Moyen avec sa durée, le plus rapide en haut](/img/captures/fr/coordination/mesurer-qui-arrive-en-premier.webp)

**Exemple.** Vers la Fumée aperçue, bois de Laval : le 4x4 Laval arrive en 9 min, le Binôme
Laval en 15 min. Le Drone de veille est en fin de liste, à 710 m à vol d'oiseau.

:::details

L'itinéraire de chaque Moyen vers la cible est tracé sur la carte, et sa durée s'affiche à droite de
son nom. C'est la durée qu'afficherait une Dépêche envoyée au même moment : le trajet évite les Zones
Interdite actives et les POI dangereux, et à pied la pente compte.

Les 20 plus rapides sont tracés, **Voir les suivants** en ajoute 20. Survoler une ligne de la liste
met son trajet en avant, un clic sélectionne le Moyen. Mesurer n'envoie personne : pour envoyer un
Moyen, utilisez **Envoyer vers un POI**.

Un Moyen sans chemin vers la cible est en fin de liste, avec **Aucun chemin**. Un drone ou un bateau
aussi, avec sa distance à vol d'oiseau. Quand la cible est un Moyen, il n'est pas dans la liste.

Quand la cible ou un Moyen bouge, le classement suit, au plus toutes les 30 secondes (toutes les
minutes au-delà de 30 Moyens). Tant que le pointeur est sur la liste, l'ordre ne change pas. Si le
POI visé est supprimé ou archivé, **Vers** revient à **Tous les moyens**.

En **Vol d'oiseau**, les traits sont droits et la liste va du plus proche au plus loin.

:::

### :icone[table] Voir toutes les valeurs en tableau {#tableau}

Les distances ou les temps de trajet de chaque Moyen vers chaque autre, dans un tableau.

1. Dans l'onglet **Entre moyens**, avec **Vers** sur **Tous les moyens**, cliquez sur
   **Ouvrir le tableau**.
2. Choisissez **Vol d'oiseau** ou **Temps de trajet**, en haut du tableau.
3. Survolez une case pour voir son trajet sur la carte.

[Le tableau Entre moyens en bas de la carte : 4 min du 4x4 Laval au Binôme Laval, son trajet sur la carte](/img/captures/fr/coordination/mesurer-tableau.webp)

**Exemple.** Ligne 4x4 Laval, colonne Binôme Laval : 4 min. Le trajet s'affiche sur la carte.

:::details

Chaque ligne part d'un Moyen, chaque colonne en est l'arrivée. Plus une case est verte, plus la
valeur est petite. Une case sans valeur affiche « – » : un drone ou un bateau en **Temps de
trajet**, ou **Aucun chemin** entre les deux, dans son infobulle.

Le tableau prend le bas de la carte et la carte se recadre pour garder tous les Moyens visibles. La
première ligne et la première colonne restent en place quand le tableau défile. Survoler une case,
ou l'atteindre avec Tab, met sa ligne et sa colonne en gras.

**Copier** met le tableau dans le presse-papiers, prêt à coller dans un tableur : durées en minutes,
distances en mètres.

La croix ou Échap revient au panneau.

:::

## Limites et problèmes fréquents

- **« Itinéraire indisponible ».** Le calcul des trajets ne répond pas. Le mode **Vol d'oiseau**
  reste utilisable.
- **Pas de mesure dans le Rejeu, sur un lien public ni sur une Opération close.** Le bouton n'y
  est pas.
- **Pas encore sur téléphone.** Sous 768 pixels de large, le bouton **Mesurer** n'apparaît pas.
- **25 points au plus** par mesure.
- **À pied, « Pente non comptée ».** Dans **Entre moyens**, la durée à pied ne tient pas compte de
  la pente. L'onglet **Distance** la compte.
- **Au-delà de 40 Moyens**, seuls les traits vers le plus proche de chacun sont dessinés.
- **100 Moyens au plus** pour les temps de trajet. Au-delà, filtrez la liste de Pilotage.
