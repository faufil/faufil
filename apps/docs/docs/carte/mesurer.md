---
title: Mesurer sur la carte
sidebar_position: 5
icon: ruler
description: Mesurer une distance, voir les distances et les temps de trajet entre les Moyens, qui arrive en premier, et jusqu'où chacun peut aller.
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

**Mesurer** est à droite de **Calques**, en haut de la carte. Sur un téléphone, c'est le bouton rond
au-dessus des boutons de la carte. Il est proposé à tous les rôles sauf l'Observateur, tant que
l'Opération est ouverte.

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

### :icone[timer] Voir jusqu'où un moyen peut aller {#zone-d-acces}

Ce que chaque Moyen peut atteindre en 5, 10, 15 ou 30 minutes, à partir de maintenant.

1. Dans le panneau **Mesurer**, ouvrez l'onglet **Zone d'accès**.
2. Choisissez une à trois durées.
3. Cochez les Moyens. À l'ouverture, ceux sélectionnés dans Pilotage sont déjà cochés.

[Zone d'accès du 4x4 Laval : ses zones à 5, 10 et 15 min, le reste de la carte assombri](/img/captures/fr/coordination/mesurer-zone-d-acces.webp)

**Exemple.** Le 4x4 Laval coché seul, avec 5, 10 et 15 min : trois contours autour de lui, chacun
avec sa durée, et la carte de plus en plus sombre au-delà.

:::details

Ce qui est hors d'atteinte est assombri. Avec plusieurs durées, chaque palier est plus sombre que le
précédent. Choisir une quatrième durée retire la plus ancienne.

Avec un seul Moyen coché, chaque durée a son contour, avec la durée écrite dessus. Avec plusieurs,
l'ombre suit ce que l'ensemble des Moyens atteint : un endroit qui reste sombre au milieu est un
trou que personne n'atteint à temps. Survolez un Moyen, sur la carte ou dans la liste, pour voir
son contour. Chaque Moyen coché a un cercle noir sur la carte.

[Zones d'accès de neuf Moyens à 15 min : les trous restent sombres](/img/captures/fr/coordination/mesurer-zones-de-tous.webp)

La zone compte avec le profil du Type du Moyen, **À pied** ou **Véhicule**, et évite les Zones
Interdite actives et les POI dangereux. Elle ne compte pas la pente. Elle part de la dernière
position connue : pour une position qui n'est plus à jour, la liste affiche **Vu il y a …**. Ce
n'est pas la zone théorique d'un Moyen perdu, qui dit où il a pu aller et garde son propre dessin.

Les zones arrivent les unes après les autres. Tant qu'il en manque, le compte affiche par exemple
« 12 sur 30 », et l'ombre n'apparaît qu'une fois toutes les zones arrivées. Un Moyen dont la zone
n'a pas pu être calculée affiche **Indisponible** et ne compte pas dans l'ombre.

**Suivre les moyens**, coché au départ, recalcule les zones quand les Moyens bougent, au plus une
fois par minute. Décoché, les zones restent où elles sont, pour comparer.

:::

### :icone[mouse-pointer-click] Mesurer depuis un clic droit ou la sélection {#depuis-la-carte}

Ouvrir **Mesurer** avec le point, le POI ou les Moyens déjà choisis, depuis le clic droit ou la barre de sélection.

1. Faites un clic droit sur la carte, sur un Moyen ou sur un POI.
2. Choisissez **Mesurer depuis ici** ou **Voir qui est le plus proche**. Sur un Moyen, **Voir la
   zone d'accès** est aussi proposé.

[Clic droit sur la carte : Mesurer depuis ici et Voir qui est le plus proche, sous Créer un moyen ici et Créer un POI ici](/img/captures/fr/coordination/mesurer-clic-droit.webp)

**Exemple.** Clic droit sur la Fumée aperçue, bois de Laval, puis **Voir qui est le plus proche** :
l'onglet **Entre moyens** s'ouvre en temps de trajet vers ce POI.

:::details

**Mesurer depuis ici** ouvre l'onglet **Distance** avec ce point posé, à la place des points
d'avant. **Voir qui est le plus proche** ouvre **Entre moyens** en **Temps de trajet**, avec ce
point, ce POI ou ce Moyen dans **Vers**. **Voir la zone d'accès** ouvre **Zone d'accès** avec ce
seul Moyen coché, à 15 min. Un drone ou un bateau n'a pas cette entrée.

Quand des Moyens sont sélectionnés, la barre de sélection propose **Mesurer** et **Zone d'accès**.
**Mesurer** ouvre **Entre moyens** limité à ces Moyens : le panneau affiche par exemple « 3 moyens
sélectionnés », et **Tous les moyens** revient à tous. **Zone d'accès** coche ces Moyens. Si la
barre manque de place, les deux passent dans le menu **⋯**.

[La barre de sélection avec trois Moyens : Envoyer vers un POI, Mesurer et Zone d'accès](/img/captures/fr/coordination/mesurer-selection.webp)

La mesure garde les Moyens sélectionnés au moment du clic : changer la sélection ensuite ne la
change pas.

En 3D, le clic droit sur le fond de carte propose d'abord de remettre la carte à plat.

:::

### :icone[smartphone] Sur un téléphone {#sur-un-téléphone}

Sous 768 pixels de large, un viseur au milieu de la carte pose les points.

1. Touchez **Mesurer**, le bouton rond au-dessus des boutons de la carte.
2. Déplacez la carte sous le viseur, puis touchez **Ajouter ce point**.
3. Près d'un Moyen ou d'un POI, le bouton prend son nom, par exemple **Ajouter Binôme Laval**.
   Toucher un Moyen ou un POI sur la carte l'ajoute aussi.

[Sur un téléphone, le viseur au milieu de la carte, la distance du dernier point et Ajouter ce point](/img/captures/fr/coordination/mesurer-sur-telephone.webp)

**Exemple.** Un point près de Molières-Glandaz, puis le Local de l'association touché sur la carte :
2,0 km.

:::details

La flèche retire le dernier point, **Effacer** les retire tous. La croix ferme la mesure, comme un
onglet touché en bas de l'écran. Le panneau garde ses trois hauteurs. Tout en haut, la carte est
cachée : **Ajouter ce point** ramène d'abord le panneau à
mi-hauteur, sans rien ajouter.

**Entre moyens** n'a pas de tableau. Touchez un Moyen ou un POI sur la carte, ou une ligne de
**Tous les moyens**, pour en faire la cible. Dans la liste vers la cible, touchez une ligne pour
mettre son trajet en avant, et touchez-la encore pour l'enlever. Avec **Point sur la carte**,
placez le viseur, puis touchez **Viser ici**.

**Copier le tableau** met dans le presse-papiers le tableau de l'ordinateur. Il n'est pas proposé
en **Temps de trajet** vers une cible : seuls les temps vers elle sont calculés.

**Zone d'accès** a les mêmes durées et les mêmes cases. Touchez un Moyen sur la carte pour le
cocher ou le décocher. Les Moyens déjà cochés à l'ouverture sont en haut de la liste, et
**Suivre les moyens** reste en bas du panneau. **30 moyens au plus** et **Pente non comptée**
s'écrivent sous la liste quand ils s'appliquent. L'ombre se voit aussi au-dessus du panneau quand
il est en bas.

Un appui long remplace le clic droit : sur la carte, un Moyen ou un POI, **Mesurer depuis ici** et
**Voir qui est le plus proche** viennent après un trait, sous les autres actions. Sur un Moyen,
**Voir la zone d'accès** aussi. En mode **Sélectionner**, **Mesurer** et **Zone d'accès** sont en
haut du menu **⋯**, et quittent le mode.

Un nom qui recouvrirait un marqueur ou une valeur est masqué. La valeur reste.

:::

## Limites et problèmes fréquents

- **« Itinéraire indisponible ».** Le calcul des trajets ne répond pas. Le mode **Vol d'oiseau**
  reste utilisable.
- **Pas de mesure dans le Rejeu, sur un lien public ni sur une Opération close.** Le bouton et
  les entrées du clic droit ou de l'appui long n'y sont pas.
- **25 points au plus** par mesure.
- **À pied, « Pente non comptée ».** Dans **Entre moyens**, la durée à pied ne tient pas compte de
  la pente. L'onglet **Distance** la compte.
- **Au-delà de 40 Moyens**, seuls les traits vers le plus proche de chacun sont dessinés.
- **100 Moyens au plus** pour les temps de trajet. Au-delà, filtrez la liste de Pilotage.
- **30 Moyens et trois durées au plus** dans **Zone d'accès**. Une fois 30 Moyens cochés, les
  autres cases sont grisées.
- **Un drone ou un bateau n'a pas de zone d'accès.** Sa case est grisée, avec **Pas d'itinéraire**.
