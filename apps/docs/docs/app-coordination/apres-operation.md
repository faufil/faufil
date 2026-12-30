---
sidebar_position: 6
title: Rejeu
icon: rotate-ccw-clock
description: Revoir le déroulé d'une Opération sur la carte.
share_title: "Rejeu d'une opération"
share_description: "Revoir les déplacements d'une opération sur la carte. L'écran est masqué par défaut."
---

# Rejeu

Le **Rejeu** (anciennement « Remontée dans le temps ») rejoue le déroulé de l'Opération sur la
carte. Il se trouve en bas du menu, sous **Analyse**, juste au-dessus de Paramètres.

[Le Rejeu à 12:40:15 : le bandeau Position au, les Moyens à leur place d'alors, la barre d'activité et le curseur en bas](/img/captures/fr/coordination/rejeu.webp "La trace est pleine jusqu'à l'instant choisi, puis pâle.")

:::caution Fonctionnalité en chantier
Le Rejeu est aujourd'hui **masqué par défaut** dans la navigation : c'est un chantier en cours,
pas encore proposé à l'ensemble des organisations. Un Gestionnaire d'instance le voit toujours. Si
vous en avez besoin sur faufil.app, écrivez à [hello@faufil.org](mailto:hello@faufil.org).
:::

:::reperes[Qui y a accès]

- **Admin, Éditeur, Membre, Acteur** Ouvrent le Rejeu de l'Opération.
- **Observateur** N'y a pas accès.

:::

Le Journal, son export, la clôture et la conservation des données sont dans la rubrique
**Après l'opération** : [Journal et export](/apres/journal-et-export) et
[Clôture et données](/apres/cloture-et-donnees).

## Revoir l'Opération

1. **Ouvrez le Rejeu.**\
   L'historique de l'Opération se charge une fois. Ensuite, le curseur et la lecture répondent
   tout de suite.
2. **Glissez le curseur.**\
   Chaque Moyen apparaît à sa dernière position relevée à cet instant, avec son équipage
   d'alors. Sa trace est pleine jusqu'à ce point, et la suite de son trajet est en pointillé
   pâle.
3. **Ou lancez la lecture.**\
   Lecture et Pause, à la vitesse **×4**, **×16** ou **×64**. À ×64, une Opération de 5 h se
   rejoue en 5 min environ. Depuis le direct, Lecture rembobine au début et rejoue toute
   l'Opération.
4. **Revenez au direct.**\
   Le bouton **Revenir au direct** du bandeau.

:::reperes[Ce que montre l'écran]

- **Le bandeau** En haut au centre de la carte : **« En direct »** quand la carte suit le temps
  réel, **« Position au HH:MM:SS · il y a … »** dès que vous reculez.
- **La barre d'activité** Au-dessus du curseur : plus une barre est haute, plus il y avait de
  Moyens en mouvement. Survolez-la pour lire l'heure et le nombre.
- **Le nombre en mouvement** Dans la barre du bas, à côté de l'heure : les Moyens en mouvement
  à l'instant affiché.
- **Au clavier** Curseur sélectionné, les flèches avancent ou reculent d'une seconde, **Maj +
  flèche** d'une minute.

:::

## Sur un téléphone {#sur-un-téléphone}

Sous 768 pixels de large, le Rejeu s'ouvre depuis **Plus**. La carte prend tout l'écran, et la
barre de lecture se place au-dessus des onglets du bas.

1. **Touchez le curseur ou glissez-le.**\
   L'heure choisie s'affiche au-dessus de votre doigt. Le curseur avance d'une minute à la fois.
2. **Pour viser une minute précise, montez le doigt au-dessus de la barre.**\
   Plus le doigt est haut, plus l'heure avance lentement, jusqu'à 16 fois moins vite que sur la
   barre.
3. **Touchez un Moyen** pour lire son nom et son statut à l'heure choisie. La croix referme la
   fiche.

La barre d'activité et le nombre de Moyens en mouvement ne s'affichent pas sur un téléphone.

Sur une Opération très longue, si l'historique dépasse ce que le serveur renvoie en une fois, un
message prévient que la trace est peut-être incomplète. Le début de l'Opération est toujours
gardé.

:::note Limites de cette première version
Le Rejeu restitue les **Moyens** : position, équipage, trace. Sur la carte, le **statut** et sa
couleur restent ceux d'aujourd'hui. Sur un téléphone, toucher un Moyen donne son statut à l'heure
choisie. Les POI, les Zones, le Journal et les itinéraires restent à leur état actuel.
:::
