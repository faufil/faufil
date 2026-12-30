---
title: Zones
sidebar_position: 2
app: true
icon: pentagon
description: Dessiner un secteur, ou une zone à éviter.
pastilles: [App Coordination, App Terrain, Admin et Éditeur]
gestes: true
hide_table_of_contents: true
share_title: "Zones sur la carte"
share_description: "Dessiner un secteur sur la carte de l'opération, et interdire son passage aux itinéraires calculés."
---

# Zones

## À quoi ça sert

[Pilotage : une Zone rouge dessinée autour du bois de Laval, sur la carte](/img/captures/fr/coordination/zone.webp "La couleur et la bordure viennent du Type de zone.")

Une Zone est un polygone dessiné sur la carte de l'Opération : un secteur bouclé, un périmètre
de danger, un secteur de recherche. Elle a un nom, un Type de zone (couleurs et bordure) et une
nature.

:::cartes

- **Interdite** Les itinéraires calculés la contournent. C'est la seule différence avec une
  Zone Information.
- **Information** La Zone est seulement affichée. Elle ne change aucun itinéraire.
- **Active ou levée** Une Zone levée disparaît de la carte et ne dévie plus les itinéraires.
  Elle peut être réactivée.

:::

Toutes les Organisations de l'Opération voient les Zones, y compris sur le lien public.

## Activer

Les Zones n'ont rien à activer. Il faut au moins un Type de zone, dans **Paramètres › Types de
zones**. Pour chaque Type, un Admin ou un Éditeur règle :

- le **Nom**. Un nom déjà porté par un autre Type est signalé sous le champ, sans être refusé ;
- les **Itinéraires** : **Contourner** (aucun itinéraire ne traverse la Zone, qui est
  **Interdite**) ou **Aucun effet** (la Zone est seulement affichée, en **Information**) ;
- la **Couleur de bordure**, le **Style de bordure** (**Continu** ou **Pointillé**) et
  l'**Épaisseur de bordure** ;
- un **Remplissage**, facultatif.

Dans la liste des Types, la colonne **Itinéraires** affiche **Contournée** ou **Aucun effet**.

Ce choix ne sert qu'aux Zones dessinées ensuite. Une Zone déjà dessinée garde le sien, et la
fenêtre le rappelle dès que vous le changez. Pour changer une Zone existante, voir
[Modifier une Zone](#modifier-une-zone).

Une nouvelle Organisation a trois Types de zone : « Interdite » et « Dangereuse », contournées,
et « Information », sans effet.

Les Types d'une nouvelle Opération sont copiés depuis les modèles de l'Organisation, voir
[Catalogues d'organisation](/app-coordination/administration#catalogues-dorganisation-modèles).
**Reprendre un modèle** copie ensuite dans l'Opération un modèle ajouté depuis.

## Côté coordination

Dessiner, modifier, lever et supprimer une Zone est réservé à un Admin ou un Éditeur de
l'Opération.

### :icone[pentagon] Dessiner une Zone {#dessiner-une-zone}

Un polygone posé sommet par sommet sur la carte.

1. Dans l'onglet **Points d'intérêt**, cliquez sur **Zone** et choisissez un Type de zone.
2. Cliquez sur la carte pour poser chaque sommet, puis fermez le polygone.
3. Dans **Créer une Zone**, donnez un **Nom** et vérifiez l'**Effet** : **Interdite** ou
   **Information**.
4. Validez.

[Une Zone Feu interdit est dessinée point par point, puis nommée](/videos/app-coordination/dessiner-une-zone.mp4 "19 secondes, sans son.")

**Exemple.** « Bois de Laval », du Type de zone Feu interdit, en **Information**.

:::details

Le bouton **Zone** est dans la section **Ajouter à la carte**. Pendant le tracé, Ctrl + Z
retire le dernier sommet posé. Pour abandonner, cliquez à nouveau sur **Zone**.

L'**Effet** est pré-rempli par le Type de zone, et reste modifiable. Fermer la fenêtre sans
valider efface le tracé.

Deux autres chemins créent des Zones, avec la nature du Type de zone choisi :

- un polygone d'un calque, avec **Convertir en Zone**, voir
  [Convertir en POI ou en Zone](/carte/calques#convertir-en-poi-ou-en-zone) ;
- un fichier ou une adresse importés depuis l'onglet **Calques** (**Importer**), avec une Zone
  par partie d'un polygone en plusieurs parties.

:::

### :icone[pencil] Modifier une Zone {#modifier-une-zone}

Son nom, sa nature et son Type de zone, ou son tracé.

1. Dans l'onglet **Points d'intérêt**, ouvrez le menu **⋯** de la ligne de la Zone.
2. Choisissez **Modifier**.
3. Changez le **Nom**, l'**Effet** (Interdite ou Information) ou le **Type de zone**, puis
   cliquez sur **Enregistrer**.

[La fenêtre Modifier la zone : Bois de Laval, Interdite, Type de zone Feu interdit](/img/captures/fr/coordination/fiche-zone.webp)

**Exemple.** « Bois de Laval » passe d'**Information** à **Interdite**.

:::details

**Modifier le tracé**, au clic droit sur la Zone, permet de faire glisser ses sommets.
**Confirmer** enregistre, **Annuler** ou Échap garde le tracé d'origine. On ne peut ni ajouter
ni retirer de sommet, ni déplacer la Zone entière.

:::

### :icone[eye-off] Lever une Zone {#lever-ou-supprimer-une-zone}

Une Zone levée quitte la carte et les itinéraires, sans être effacée.

1. Faites un clic droit sur la Zone, ou ouvrez le menu **⋯** de sa ligne.
2. Choisissez **Lever la zone**.
3. Pour la retrouver, cochez **Zones levées** dans l'onglet **Points d'intérêt**. Son menu
   **⋯** propose **Réactiver la zone**.

[L'onglet Points d'intérêt, avec la case Zones levées sous les filtres](/img/captures/fr/coordination/points.webp)

**Exemple.** Le feu est éteint : levez « Bois de Laval ». Elle ne dévie plus les itinéraires.

:::details

Une Zone levée apparaît barrée dans la liste, avec le badge **Levée**.

**Supprimer** efface la Zone et son historique, après confirmation. Préférez lever une Zone
qui a servi.

Le Journal garde la création, la levée, la réactivation et la suppression d'une Zone, avec leur
auteur. Un changement de nom, de nature ou de tracé n'y figure pas.

:::

### :icone[route] Faire contourner une Zone {#effet-sur-les-itinéraires}

Le calcul d'itinéraire contourne les Zones **Interdite** actives.

[L'itinéraire de 4x4 Laval passe à côté d'une Zone rouge, près de Molières-Glandaz](/img/captures/fr/coordination/zone-evitee.webp)

**Exemple.** L'itinéraire de 4x4 Laval longe la Zone de Molières-Glandaz sans la traverser.

:::details

Le calcul contourne aussi un cercle autour de chaque POI dangereux (voir
[POI](/carte/poi#activer)). Il s'applique aux Dépêches, aux Tournées et au Nouveau routage. Les
deux apps rappellent que les itinéraires sont une suggestion, pas une garantie de sécurité.

Quand une Zone Interdite apparaît ou change de forme, les itinéraires en cours qui la
traversent sont recalculés aussitôt. C'est le cas d'une Zone dessinée, convertie depuis un
calque, réactivée, passée en **Interdite**, redessinée ou dont le lot est restauré.

Une Zone qui ne fait plus obstacle (levée, passée en **Information**, archivée avec son lot) ne
relance rien sur le moment : le prochain recalcul de l'itinéraire passe par elle. Changer le
nom ou le Type de zone ne relance rien.

Si aucun chemin ne contourne la Zone, la fenêtre **Assigner un Moyen** indique **Itinéraire
introuvable** pour ce Moyen. Faufil ne trace pas de ligne droite à la place.

#### Ce qu'une Zone Interdite ne fait pas {#ce-quune-zone-interdite-ne-fait-pas}

- **Elle ne prévient personne quand un Moyen y entre.** Elle n'ouvre pas d'alerte,
  n'envoie pas de notification et n'écrit rien au Journal. Surveillez la carte.
- **Elle n'empêche pas d'y aller.** Seul l'itinéraire proposé la contourne.
- **Elle ne prévient pas le terrain.** L'App Terrain affiche la Zone, sans avertissement quand
  on s'en approche.

:::

### :icone[smartphone] Sur un téléphone {#sur-un-téléphone}

Sous 768 pixels de large, une Zone se dessine au doigt.

1. Dans l'onglet **Points**, touchez **Ajouter**, puis **Zone**.
2. Touchez un Type de zone, puis **Dessiner**. Le panneau se réduit.
3. Touchez la carte à chaque sommet.
4. Touchez **Terminer**, puis donnez un **Nom** dans **Créer une Zone**.

[Sur un téléphone, une Zone de quatre sommets dessinée au doigt, avec Annuler et Terminer au-dessus du panneau](/img/captures/fr/coordination/zone-sur-telephone.webp)

**Exemple.** Quatre sommets autour du bois de Laval, puis **Terminer**.

:::details

**Terminer** reste grisé tant que la Zone a moins de trois sommets. **Annuler** efface le tracé,
sans rien enregistrer.

**Modifier le tracé**, dans le menu de l'appui long sur la Zone, affiche ses sommets en plus grand. Faites-les
glisser, puis touchez **Terminer**, ou **Annuler** pour garder le tracé d'origine.

Touchez la ligne d'une Zone pour centrer la carte dessus et afficher **Modifier**, **Lever la zone**
et **Supprimer**.

:::

## Côté terrain

### :icone[pentagon] Voir les Zones {#voir-les-zones}

Les Zones actives s'affichent sur la carte, avec leur nom au centre.

1. Touchez une Zone pour ouvrir sa fiche.
2. Touchez **Fermer** pour la refermer.

[La Carte de l'App Terrain : la Zone Vallon sans réseau en pointillé, une Zone rouge autour du bois de Laval](/img/captures/fr/terrain/carte.webp "© IGN")

**Exemple.** « Vallon sans réseau » s'affiche en pointillé, son nom au centre.

:::details

Chaque Zone prend la couleur, la bordure et le remplissage de son Type. Les Zones levées n'y
figurent pas.

La fiche donne le nom, le Type de zone, et **Zone interdite** ou **Zone d'information**. Elle
ne dit pas si la Zone est active : seules les Zones actives sont sur la carte.

L'itinéraire affiché vers votre destination vient du serveur : il contourne les mêmes Zones
Interdite que celui de la coordination.

L'App Terrain ne permet pas de dessiner, modifier ou lever une Zone.

:::

## Sans réseau

- **Les Zones déjà chargées restent affichées.** Même après un redémarrage de l'application.
  Voir [Hors ligne](/carte/hors-ligne).
- **Une Zone dessinée ou levée pendant la coupure n'apparaît pas tout de suite.** Elle s'affiche
  au retour du réseau.

## Limites et problèmes fréquents

- **Une Zone met jusqu'à 15 secondes à apparaître sur le téléphone.** L'App Terrain relit les
  Zones toutes les 15 secondes.
- **Un tracé qui se croise lui-même est accepté.** Sans message. Vérifiez la forme avant de
  valider.
- **Pas de description sur une Zone.** Le nom est le seul texte.
