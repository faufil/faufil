---
title: Envoyer un moyen
sidebar_position: 2
app: true
icon: send
description: Donner une destination à un Moyen.
share_description: "Envoyer un moyen vers un point ou vers un autre moyen, avec un itinéraire et la détection de l'arrivée."
gestes: true
hide_table_of_contents: true
---

# Envoyer un moyen

## À quoi ça sert

[L'onglet Pilotage : 4x4 Die en route vers Citerne de Sallières, son itinéraire tracé sur la carte](/img/captures/fr/coordination/pilotage.webp "Chaque Moyen en route montre sa destination, la distance et la durée restante.")

:::cartes

- **Une Dépêche** Elle envoie un Moyen vers une destination : un POI, ou un autre Moyen qu'il
  doit rejoindre.
- **Un itinéraire** Le serveur le calcule, l'équipage le voit sur sa carte.
- **L'arrivée** Elle est détectée à 50 m de la destination.

:::

Un Moyen a une seule Dépêche à la fois : une nouvelle remplace la précédente. Plusieurs Moyens
peuvent aller au même POI. Pour enchaîner plusieurs POI, voir
[Routage et tournées](/pilotage/routage).

## Activer

Envoyer un Moyen n'a rien à activer. Dans **Paramètres › Autorisations**, l'interrupteur
**Choisir son POI** (activé par défaut) permet à l'équipage de s'envoyer lui-même vers un POI,
sans attendre la coordination.

## Côté coordination

Envoyer un Moyen est réservé à un Admin ou un Éditeur de l'Opération. Un Éditeur peut envoyer les
Moyens de toutes les Organisations de l'Opération.

::groupe[Envoyer]

### :icone[send] Envoyer vers un POI {#envoyer-vers-un-poi}

Sélectionnez les Moyens, puis choisissez le POI : chacun part avec sa propre Dépêche.

1. Cliquez sur un ou plusieurs Moyens, sur la carte ou dans **Pilotage**.
2. Dans la barre en bas de la carte, cliquez sur **Envoyer vers un POI**.
3. Dans la fenêtre, cherchez le POI et cliquez dessus. Pour un seul Moyen, les POI sont du plus
   proche au plus loin, avec leur Type et leur distance à vol d'oiseau.

[Un Moyen reçoit une destination depuis l'App Coordination](/videos/app-coordination/envoyer-un-moyen.mp4 "14 secondes, sans son.")

**Exemple.** 4x4 Die part vers Citerne de Sallières. Sa carte dans **Pilotage** affiche
**En route** et « 1,6 km · 2 min ».

:::details

La barre de sélection affiche « 2 moyens sélectionnés », **Envoyer vers un POI**, puis les
[actions groupées](#agir-sur-plusieurs-moyens). La croix ou Échap vide la sélection.

Chaque chemin crée la même Dépêche :

- **Alt + clic droit sur un POI**, Moyens sélectionnés : la Dépêche part aussitôt.
- **Clic droit sur un POI**, Moyens sélectionnés : **Aller ici**.
- **Menu ⋯ d'un Moyen** dans **Pilotage** : **Envoyer vers un POI**, comme le clic droit sur un
  Moyen de la carte.
- **Clic droit sur un POI**, ou menu **⋯** de sa ligne dans l'onglet **Points d'intérêt** :
  **Assigner un Moyen**. Cocher un Moyen l'envoie, le décocher le rappelle.

**Envoyer vers un POI** ouvre la fenêtre du même nom : cherchez le POI, cliquez dessus,
et tous les Moyens sélectionnés partent, chacun avec sa propre Dépêche.

**Aller ici** sur un endroit vide de la carte (ou Alt + clic droit) crée un POI temporaire
« Destination » et y envoie les Moyens sélectionnés. Il disparaît des listes quand plus aucune
Dépêche ne le vise ; **Conserver ce point** le garde. Voir [POI](/carte/poi).

:::

### :icone[users] Rejoindre un autre Moyen {#rejoindre-un-autre-moyen}

La destination peut être un Moyen en mouvement : l'itinéraire suit la cible.

1. Ouvrez la fenêtre **Envoyer vers un POI**.
2. Sous **Rejoindre un autre moyen**, cliquez sur le Moyen à rejoindre.

[La fenêtre Envoyer vers un POI, recherche « Laval » : deux POI, puis Binôme Laval et 4x4 Laval sous Rejoindre un autre moyen](/img/captures/fr/coordination/rejoindre-un-moyen.webp)

**Exemple.** Avec « Laval » dans la recherche, 4x4 Laval et Binôme Laval sont proposés sous
**Rejoindre un autre moyen**.

:::details

L'itinéraire se recalcule quand la cible s'écarte de plus de 250 m. Depuis une Alerte ouverte,
**Dépêcher un Moyen** envoie un Moyen vers celui qui est en Alerte, voir
[Alertes et responsables](/securite/alertes).

Sur son téléphone, l'équipage voit « Rejoindre 4x4 Laval » sur la carte et dans **Moi**, avec
la distance et l'âge de la dernière position de ce Moyen. Le tracé suit la cible. **Naviguer**
mène à sa dernière position connue. Sans position reçue, l'app affiche « Position inconnue ».
L'arrivée n'est pas détectée : l'équipage appuie sur **Je suis arrivé**.

:::

::groupe[Suivre]

### :icone[eye] Suivre la Dépêche {#suivre-la-dépêche}

À l'envoi, le Moyen passe **En route**, sauf s'il est Indisponible, Hors service ou dans un statut
personnalisé.

1. Dans **Pilotage**, lisez la destination, la distance et la durée restante du Moyen.
2. Sur un POI, ouvrez **Assigner un Moyen** pour voir les Moyens en route vers lui.
3. Lisez **Vu** ou **Pas encore vu** pour chacun.

[L'onglet Pilotage : 4x4 Die et 4x4 Laval en route, avec leur destination et le temps restant](/img/captures/fr/coordination/pilotage.webp)

**Exemple.** 4x4 Laval affiche « Fumée aperçue, bois … 2,9 km · 9 min ».

:::details

La fenêtre **Assigner un Moyen** d'un POI indique aussi, pour chaque Moyen, un avertissement
**Itinéraire introuvable** ou **Itinéraire indisponible**, et **Recalculer l'itinéraire**. Un
Moyen arrivé quitte cette liste : sa Dépêche est terminée. **Vu** veut dire que l'équipage a eu la
destination sous les yeux.

Sur la carte, l'itinéraire relie le Moyen à sa destination. Survolez ou sélectionnez le Moyen pour
voir la durée et la distance au milieu du trajet. Dans **Pilotage**, la carte du Moyen donne la
destination, la distance et la durée restante (« 1,2 km · 8 min »).

#### L'itinéraire {#litinéraire}

Le serveur calcule l'itinéraire selon le profil du Type de Moyen (piéton, véhicule, poids lourd).
Il contourne les Zones Interdite actives et un cercle autour de chaque POI dangereux, sauf la
destination elle-même. Voir [Zones](/carte/zones#effet-sur-les-itinéraires).

Il est recalculé quand :

- le Moyen s'écarte de plus de 75 m de son tracé (au plus une fois toutes les 30 secondes) ;
- la destination est déplacée, ou la cible s'écarte de plus de 250 m ;
- une Zone Interdite ou un POI dangereux apparaît sur le trajet ;
- quelqu'un clique sur **Recalculer l'itinéraire**.

Sans itinéraire, la carte de la coordination trace une ligne droite en pointillés bleus, et
**Pilotage** donne la distance à vol d'oiseau (« ~1,2 km »), sans durée. Les itinéraires sont une
suggestion, pas une garantie de sécurité.

#### Arrivée {#arrivée}

Le serveur détecte l'arrivée quand le Moyen passe à moins de 50 m de sa destination, même si le
téléphone est en poche. L'équipage peut aussi la déclarer. L'arrivée termine la Dépêche et met le
Moyen en **Actif**, sauf s'il est Indisponible, Hors service ou dans un statut personnalisé. Un
message s'affiche côté coordination : « VL 1 arrivé à Poste nord ».

#### Journal {#journal}

Le Journal garde l'envoi, la prise de connaissance (« VL 1 a vu Poste nord ») et l'arrivée. Un
rappel, **Annuler le trajet** et l'arrivée y écrivent « VL 1 désassigné de Poste nord ». Une
Dépêche remplacée par une nouvelle n'y laisse pas de trace de fin.

:::

### :icone[route-off] Rappeler un Moyen {#rappeler-un-moyen}

**Annuler la destination** termine la Dépêche, sans confirmation.

1. Dans **Pilotage**, ouvrez le menu **⋯** du Moyen.
2. Choisissez **Annuler la destination**.

[Le menu ⋯ de 4x4 Die, en route vers Citerne de Sallières : Annuler la destination est dans la liste](/img/captures/fr/coordination/depeche-en-cours.webp)

**Exemple.** 4x4 Die ne va plus à Citerne de Sallières et repasse **Disponible**.

:::details

Le Moyen repasse **Disponible**, sauf s'il est Indisponible, Hors service ou dans un statut
personnalisé.

:::

### :icone[list] Agir sur plusieurs Moyens {#agir-sur-plusieurs-moyens}

La barre de sélection, en bas de la carte, agit sur tous les Moyens sélectionnés.

1. Sélectionnez les Moyens, sur la carte ou dans **Pilotage**.
2. Dans la barre, choisissez **Statut**, **Annuler la destination**, **Cadrer** ou le menu **⋯**.

[L'onglet Pilotage, avec ses Moyens rangés par Équipe et la carte à droite](/img/captures/fr/coordination/pilotage.webp)

**Exemple.** « Destination annulée pour 2 moyens. Binôme A2 et Étienne n'en avaient pas : rien
n'a changé pour eux. »

:::details

- **Statut** : les statuts du menu d'un Moyen. **Hors service** demande une confirmation quand
  un des Moyens a une Tournée, car les POI planifiés de sa Tournée redeviennent libres.
- **Annuler la destination** : termine la Dépêche de chaque Moyen qui en a une. Le nombre sur le
  bouton compte ces Moyens. Le bouton est grisé quand aucun n'a de destination.
- **Cadrer** : la carte montre tous les Moyens sélectionnés qui ont une position. Avec un seul
  Moyen, elle se centre sur lui.
- **⋯ › Déplacer vers une Équipe** : choisissez une Équipe, ou **Sans équipe**.
- **⋯ › Nouveau routage avec ces moyens** : ouvre la fenêtre
  [Nouveau routage](/pilotage/routage#nouveau-routage), avec ces Moyens seuls à gauche.

L'action est faite Moyen par Moyen, avec vos droits sur chacun. Un Moyen à qui elle ne
s'applique pas est sauté, et les autres changent quand même. Un message dit ensuite combien de
Moyens ont changé, lesquels ont été sautés et pourquoi. La sélection reste en place, pour
enchaîner une autre action.

:::

## Côté terrain

### :icone[map-pin-check] Suivre sa destination {#suivre-sa-destination}

Quand la coordination vous envoie quelque part, la destination apparaît en haut de la **Carte**,
avec la distance et le temps restant. Les deux se lisent sur l'itinéraire, ici comme dans **Moi**.

1. Lisez l'encadré sous le nom de l'opération : « En route · 1,2 km · 4 min ».
2. Touchez le nom du point pour voir le trajet et **Je suis arrivé**.

[La Carte : En route · 4,1 km · 1 h vers Citerne de Sallières, l'itinéraire tracé en bleu](/img/captures/fr/terrain/destination.webp "© IGN")

**Exemple.** « En route · 4,1 km · 1 h », Citerne de Sallières, avec **Naviguer** à droite.

:::details

**Prise de connaissance** : la coordination voit que vous avez pris connaissance de la destination
dès qu'elle s'affiche sur la **Carte** ou dans **Moi**, app ouverte, ou quand vous touchez
**Accepter** sur la notification « Nouvelle destination », sans ouvrir l'app. Sans réseau,
**Accepter** part au retour du réseau. **Itinéraire** ouvre la **Carte** sur le trajet.

En route, la notification de suivi porte **Je suis arrivé** et **Itinéraire**. **Je suis
arrivé** ouvre l'app, après le déverrouillage du téléphone, et enregistre l'arrivée. Si la
destination a changé entre-temps, l'app le dit et n'enregistre rien
([Les boutons des notifications](/app-terrain/notifications#boutons-des-notifications)).

La destination s'affiche aussi dans l'onglet **Moi**, qui donne **Voir le trajet**. Sans
itinéraire calculé, seule la distance s'affiche, à vol d'oiseau. Sur la carte, l'itinéraire est
tracé. À moins de 250 m, un cercle de 50 m entoure la destination, jusqu'à l'arrivée.

Avec un texte très agrandi dans les réglages du téléphone, l'encadré passe en bas de la carte, avec
l'adresse du point et **Naviguer** sur toute la largeur.

À l'arrivée, à moins de 50 m ou avec **Je suis arrivé** dans la fiche de la destination, votre
Moyen passe **Actif**, sauf s'il est Indisponible, Hors service ou dans un statut personnalisé.

[Le message « Arrivée enregistrée. Vous voici à Citerne de Sallières. » en haut de la Carte](/img/captures/fr/terrain/arrivee.webp "© IGN")

:::

### :icone[route] Naviguer jusqu'à la destination {#naviguer-jusquà-la-destination}

Le guidage oriente la carte selon votre cap et annonce la prochaine manœuvre.

1. Touchez **Naviguer**.
2. Suivez la manœuvre, sa distance et le temps restant, puis « Arrivée » à la dernière.
3. Touchez **Arrêter** pour quitter le guidage. La destination reste affichée.

[Une destination arrive, la navigation est lancée jusqu'à l'arrivée](/videos/app-terrain/destination-et-navigation.mp4 "29 secondes, sans son.")

**Exemple.** « 438 m, Tournez à droite », vers Citerne de Sallières, à 4,1 km.

:::details

Il n'y a pas de guidage vocal.

:::

### :icone[map-pin] S'envoyer soi-même {#senvoyer-soi-même}

Si l'Opération autorise **Choisir son POI**, la Dépêche part sans validation de la coordination.

1. Touchez un POI sur la **Carte**.
2. Touchez **Y aller**.

[La fiche de Fumée aperçue, bois de Laval, avec le bouton Y aller](/img/captures/fr/terrain/fiche-poi.webp "© IGN")

**Exemple.** Sur la fiche de « Fumée aperçue, bois de Laval », **Y aller** lance le trajet.

:::details

Pendant un trajet, l'app demande d'abord si vous abandonnez la destination en cours : rien ne
change avant votre réponse.

:::

### :icone[route-off] Annuler le trajet {#annuler-le-trajet}

**Annuler le trajet** met fin à la Dépêche après confirmation, qu'elle vienne de vous ou de la
coordination.

1. Touchez le nom de la destination, en haut de la **Carte**.
2. Touchez **Annuler le trajet**, puis confirmez.

[La confirmation Annuler le trajet vers Citerne de Sallières, avec Continuer le trajet dessous](/img/captures/fr/terrain/annuler-le-trajet.webp "© IGN")

**Exemple.** « Annuler le trajet vers Citerne de Sallières ? La coordination verra que vous n'y
allez plus. »

:::details

La coordination voit la Dépêche se terminer. **Continuer le trajet** garde la destination.

:::

## Sans réseau

- **Ce que vous faites part au retour du réseau.** La prise de connaissance, **Je suis
  arrivé**, l'arrivée détectée à 50 m, **Y aller** et **Annuler le trajet** sont gardés sur le
  téléphone et envoyés au retour du réseau.
- **Une nouvelle Dépêche n'atteint pas un téléphone sans réseau.** Elle s'affiche quand la
  liaison revient.

## Limites et problèmes fréquents

- **Le téléphone ne sonne pas pour une nouvelle destination.**
  :pastille[Auto-hébergement]{#sur-une-instance-auto-hébergée-le-téléphone-ne-sonne-pas-pour-une-nouvelle-destination}
  Elle apparaît quand l'app est ouverte. Ailleurs, la notification « Nouvelle destination » ne
  dit pas où aller. Doublez une Dépêche urgente d'un [message](/app-terrain/notifications).
- **L'arrivée auprès d'un autre Moyen n'est pas détectée.** L'équipage la signale avec **Je
  suis arrivé**.
- **Un Moyen nautique ou aérien n'a pas d'itinéraire.** La carte de la coordination trace une
  ligne droite.
- **Sur le terrain, pas de ligne droite de secours.** Sans itinéraire, seule la destination
  s'affiche.
- **Un Acteur ne voit pas Y aller.** Même quand l'Opération l'autorise.
- **Envoyer un Moyen Indisponible ou Hors service est possible.** Son statut ne change pas.
