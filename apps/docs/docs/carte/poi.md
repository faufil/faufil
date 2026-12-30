---
title: Points d'intérêt (POI)
sidebar_label: POI
sidebar_position: 1
app: true
icon: map-pin
description: Poser un point que tout le monde voit.
pastilles: [App Terrain, App Coordination, Part au retour du réseau]
gestes: true
hide_table_of_contents: true
share_description: "Placer sur la carte un poste de secours, un rendez-vous ou un danger, et y envoyer un moyen."
---

# Points d'intérêt (POI)

## À quoi ça sert

[L'onglet Points d'intérêt : la liste des POI à gauche, leurs marqueurs sur la carte à droite](/img/captures/fr/coordination/points.webp "Toutes les équipes de l'Opération voient les mêmes POI.")

:::cartes

- **Un POI** Un point posé sur la carte de l'Opération : un poste de secours, un lieu de
  rendez-vous, un danger. Il a un nom et un Type (icône et couleur).
- **Une destination** La coordination y envoie un Moyen. Un équipier peut s'y envoyer lui-même
  si l'Opération le permet. Voir [Envoyer un moyen](/pilotage/envoyer-un-moyen).
- **Un POI Dangereux** Les itinéraires calculés le contournent, dans un cercle autour de lui. Le
  POI vers lequel un Moyen se dirige n'est jamais contourné.

:::

## Activer

Les POI n'ont rien à activer, mais trois réglages de l'Opération comptent.

- **Les Types de POI.** Dans **Paramètres › Types de POI**, un Admin ou un Éditeur crée un Type
  avec **Créer un type** : **Nom**, **Icône**, **Couleur** et **Dangereux par défaut**.
- **Un nom en double.** Un nom déjà porté par un autre Type est signalé sous le champ, sans être
  refusé.
- **Modifier un Type.** Cliquer un Type de la liste ouvre son volet de modification à côté ;
  **Fermer** ou Échap le referme.
- **Une saisie non enregistrée.** Passer à un autre Type, fermer le volet ou quitter la page
  demande d'abord confirmation.
- **L'ordre des Types.** Il se change par glisser-déposer. Les quatre premiers Types sont ceux
  que l'App Terrain propose en premier.
- **Les Types d'une nouvelle Opération** sont copiés depuis les modèles de l'Organisation, voir
  [Catalogues d'organisation](/app-coordination/administration#catalogues-dorganisation-modèles).
- **Le terrain peut-il créer des POI ?** Dans **Paramètres › Autorisations**, l'interrupteur
  **Créer des POI** laisse un Membre ou un Acteur poser un POI depuis l'App Terrain. Il est
  activé par défaut.
- **Contourner les POI dangereux.** Dans **Paramètres › Zone et itinéraires** : 10 m par
  défaut, de 1 à 20 000 m. L'interrupteur coupe le contournement. Il ne change que le calcul
  d'itinéraire, rien n'empêche un équipier de s'approcher du point.

[La fenêtre Créer un type : le Nom Bergerie, et le choix de l'icône rangé par thème avec sa recherche](/img/captures/fr/coordination/types-et-icones.webp)

## Côté coordination

Créer, modifier, déplacer et supprimer un POI est réservé à un Admin ou un Éditeur de
l'Opération. Un Membre ou un Observateur voit les POI sans pouvoir les changer depuis l'App
Coordination.

### :icone[map-pin-plus] Créer un POI {#créer-un-poi}

Un point sur la carte, que toutes les équipes voient.

1. Faites un clic droit sur la carte, à l'endroit voulu.
2. Choisissez **Créer un POI ici**. Le POI prend le premier Type de la liste.
3. Dans **Modifier le POI**, changez le **Nom**, le **Type** ou **Dangereux**.
4. Cliquez sur **Enregistrer**.

[Un clic droit sur la carte crée un point Observation, qui est ensuite nommé](/videos/app-coordination/nouveau-point.mp4 "13 secondes, sans son.")

**Exemple.** Un clic droit près du Rays, puis le nom « Source du Rays » et le Type Point d'eau.

:::details

Trois autres chemins créent un POI :

- **Onglet Points d'intérêt**, section **Ajouter à la carte**, bouton **Point** : choisissez
  un Type. Le POI est créé au centre de la carte, sous le nom « Nouveau point », puis la
  fenêtre **Modifier le POI** s'ouvre.
- **Recherche** : sur un lieu trouvé, le bouton **Ajouter en POI** crée un POI à cet endroit,
  avec le nom du lieu.
- **Depuis un calque** : un point d'un calque se change en POI avec **Convertir en POI**, voir
  [Convertir en POI ou en Zone](/carte/calques#convertir-en-poi-ou-en-zone).

[La fenêtre Modifier le POI : le nom Source du Rays, le Type Point d'eau, la case Dangereux](/img/captures/fr/coordination/creer-un-poi.webp)

Un lot de POI peut aussi venir d'un fichier (GeoJSON, KML, GeoPackage, shapefile zippé) ou
d'une adresse (WFS par exemple), depuis l'onglet **Calques** (**Importer**), voir
[Importer un fichier ou une adresse](/carte/calques#importer-un-fichier-ou-une-adresse).

La case **Dangereux** prend la valeur du Type choisi, puis reste modifiable point par point.
Changer le Type d'un POI existant ne la change pas.

:::

### :icone[pencil] Modifier, déplacer, supprimer {#modifier-déplacer-supprimer}

Depuis le clic droit sur un POI, ou le menu **⋯** de sa ligne.

1. Faites un clic droit sur le POI, ou ouvrez le menu **⋯** de sa ligne dans l'onglet **Points
   d'intérêt**.
2. Choisissez **Modifier**, **Marquer comme dangereux**, **Assigner un Moyen** ou **Supprimer**.
3. Pour le déplacer, faites glisser son marqueur, puis cliquez sur **Confirmer**.

[La fenêtre Modifier le POI de Chute de pierres : Type Danger, case Dangereux cochée](/img/captures/fr/coordination/fiche-poi.webp)

**Exemple.** « Chute de pierres » passe au Type Danger, avec **Dangereux** coché.

:::details

- **Modifier** change le **Nom**, le **Type** et **Dangereux**.
- **Marquer comme dangereux** ou **Marquer comme non dangereux** change la case **Dangereux**.
- **Supprimer** demande confirmation. La suppression est définitive.

Pendant un déplacement, **Annuler** remet le POI à sa place. L'adresse du POI est recalculée
après le déplacement.

:::

### :icone[list-filter] Retrouver un POI {#longlet-points-dintérêt}

L'onglet **Points d'intérêt** liste les POI et les Zones de l'Opération, par ordre alphabétique.

1. Ouvrez l'onglet **Points d'intérêt**.
2. Tapez un nom dans **Filtrer par nom…**, ou choisissez un Type.
3. Choisissez **Tout**, **Points** ou **Zones**, ou cochez **Dangereux**.

[L'onglet Points d'intérêt : les filtres en haut, puis les POI dans la vue de la carte](/img/captures/fr/coordination/points.webp)

**Exemple.** Dans la vue, Arbre en travers du sentier et Chute de pierres portent le ⚠ des POI
dangereux.

:::details

Ce qui est dans la vue de la carte vient en premier, sous **Dans la vue**, le reste sous
**Ailleurs sur la carte**, avec la distance au centre de la carte. Chaque ligne donne le Type,
le nom, l'adresse quand elle est connue, et un ⚠ pour un POI dangereux.

La case **Limiter à la vue de la carte** réduit aussi la liste. **Réinitialiser** efface les
filtres.

Sur la carte, un POI dangereux porte un **!** orange sur son marqueur.

:::

### :icone[map-pin-check] Garder un point temporaire {#le-point-temporaire}

**Aller ici** crée un point « Destination », qui disparaît des listes quand plus aucune Dépêche
ne le vise.

1. Sur la carte, faites un clic droit sur le point « Destination ».
2. Choisissez **Conserver ce point**.

[Le clic droit sur un point Destination, près de Molières-Glandaz : Conserver ce point est dans le menu](/img/captures/fr/coordination/point-temporaire.webp)

**Exemple.** Le point « Destination » de Molières-Glandaz reste sur la carte une fois conservé.

:::details

Avec des Moyens sélectionnés, **Aller ici** dans le clic droit sur la carte (ou Alt + clic
droit) crée un POI « Destination » et y envoie les Moyens. Ce point porte le badge
**Temporaire**.

:::

### :icone[smartphone] Sur un téléphone {#sur-un-téléphone}

Sous 768 pixels de large, l'onglet **Points** liste les POI et les Zones sous la carte, avec
**Tout**, **Points** et **Zones** en haut. Le bouton **Filtres** ouvre la recherche et les autres
filtres.

Touchez une ligne : la carte se centre sur le POI ou la Zone, et ses actions s'affichent dessous.
Pour un POI : **Modifier**, **Assigner un Moyen**, **Marquer comme dangereux** et **Supprimer**.

1. Touchez **Ajouter**.
2. Déplacez la carte pour mettre le repère à l'endroit voulu.
3. Touchez un Type, puis tapez un **Nom**.
4. Touchez **Ajouter ici**.

[Sur un téléphone, Ajouter un point : le repère au milieu de la carte, le nom Fumée au col et Ajouter ici](/img/captures/fr/coordination/poi-sur-telephone.webp)

**Exemple.** Le repère sur le col, le Type Fumée et le nom « Fumée au col ».

:::details

Le POI est créé au milieu de la partie de la carte que le panneau laisse visible. Sans nom, il
s'appelle « Nouveau point ». **Nouveau type**, à la fin des Types, crée un Type de POI.

Les fenêtres de modification s'ouvrent en plein écran, et **Enregistrer** reste visible en bas.
**Ajouter** n'apparaît pas pour un Observateur.

:::

## Côté terrain

### :icone[map-pin-plus] Poser un POI {#poser-un-poi}

Le bouton **+**, en bas à gauche de la carte, n'apparaît que si vous pouvez créer des POI.

1. Touchez **+**, puis déplacez la carte pour mettre la cible sur le lieu.
2. Touchez un Type. **Tous les types** donne la liste complète.
3. Changez au besoin le **Nom** et **Dangereux**.
4. Touchez **Créer**.

[Un point Fumée est placé sur la carte et nommé](/videos/app-terrain/signaler-fumee.mp4 "20 secondes, sans son.")

**Exemple.** Une fumée au-dessus du bois de Laval : le Type Fumée, **Dangereux** activé, puis
**Créer**.

:::details

[La feuille Ajouter un POI : la cible sur la carte, quatre Types et Tous les types](/img/captures/fr/terrain/ajouter-un-point.webp "© IGN")

Au toucher de **+**, la feuille **Ajouter un POI** s'ouvre et une cible apparaît sur la carte,
au-dessus de la feuille. La feuille montre quatre Types, les premiers dans l'ordre réglé par la
coordination. **Tous les types** a une recherche qui ignore les accents et les majuscules.

[Tous les types : la recherche, puis Fumée et Danger marqués Danger, Observation, Point d'eau, Poste de guet, Abri et Départ de sentier](/img/captures/fr/terrain/tous-les-types.webp "© IGN")

Dans **Nouveau POI**, le **Nom** est celui du Type par défaut, et **Dangereux** prend la valeur
du Type. **Changer de type** garde le lieu choisi.

Le POI est créé là où était la cible. Rien n'est envoyé avant **Créer** : **Annuler** ne laisse
aucune trace. Un message confirme le résultat, au nom du Type : « Point ajouté : Point
d'eau », ou « Point d'eau non créé » avec **Réessayer**.

Depuis la recherche, **Ajouter un POI ici** ouvre d'abord le choix du Type, puis la même fiche,
au lieu trouvé et sous son nom.

:::

### :icone[map-pin] Ouvrir un POI {#ouvrir-un-poi}

Sa fiche donne son nom, son Type et son adresse quand elle est connue. Un POI dangereux porte
un triangle d'alerte sur son marqueur, et sa fiche affiche **Danger**.

1. Touchez un POI sur la carte.
2. Pour vous y rendre, voir [Envoyer un moyen](/pilotage/envoyer-un-moyen#côté-terrain).

[La fiche de Fumée aperçue, bois de Laval, avec le bouton Y aller](/img/captures/fr/terrain/fiche-poi.webp "© IGN")

**Exemple.** La fiche de « Fumée aperçue, bois de Laval » propose **Y aller**.

:::details

#### Modifier ou supprimer {#modifier-ou-supprimer}

**Modifier** et **Supprimer** sont dans le menu **⋯** de la fiche, sur les POI que vous avez
posés, et sur tous les POI pour un Admin ou un Éditeur. **Modifier** ouvre la même fiche que
la création : **Nom**, **Changer de type** et **Dangereux**. Changer le Type remet **Dangereux**
à la valeur du nouveau Type.

**Supprimer** demande confirmation : le POI disparaît pour toutes les équipes. S'il est la
destination d'un Moyen, ce trajet prend fin.

Un POI ne se déplace pas depuis l'App Terrain. Demandez-le à la coordination.

:::

## Sans réseau

- **Les POI déjà chargés restent affichés.** Voir [Hors ligne](/carte/hors-ligne).
- **Créer un POI est mis en attente.** L'application affiche « Point d'eau : envoi au retour
  du réseau » (au nom du Type) et l'envoie dès que la liaison revient.
- **Modifier ou supprimer un POI est refusé sans réseau.** Réessayez une fois la liaison
  rétablie.

## Limites et problèmes fréquents

- **Les POI importés ne sont jamais dangereux.** Quel que soit leur Type. Marquez-les à la
  main après l'import.
- **Supprimer un POI efface aussi l'historique de ses Dépêches.** Y compris les passées. Pour
  un point qui a servi, préférez le laisser en place.
- **Un Éditeur ne peut pas changer le contournement des POI dangereux ni l'interrupteur Créer
  des POI.** Seul un Admin peut les changer.
- **Un Membre ne modifie que ses propres POI.** Et seulement depuis l'App Terrain. Un POI posé
  par un Admin ou un Éditeur n'a pas d'auteur : seul un Admin ou un Éditeur peut le changer.
- **L'interrupteur Créer des POI est coupé.** Les nouvelles créations sont bloquées, mais chacun
  peut encore modifier ou supprimer les POI qu'il a déjà posés.
- **Pas de description ni de photo sur un POI.** Le nom est le seul texte. Pour plus de
  détails, écrivez un message.
