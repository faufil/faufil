---
title: Routage et tournées
sidebar_position: 3
app: true
icon: route
description: Répartir les points entre les Moyens.
share_description: "Donner à un moyen une liste ordonnée de points à visiter, et répartir les points entre plusieurs moyens."
gestes: true
hide_table_of_contents: true
---

# Routage et tournées

## À quoi ça sert

:::cartes

- **Une Tournée** La liste ordonnée des POI qu'un Moyen doit visiter. En tête vient sa Dépêche
  en cours, s'il en a une, voir [Envoyer un moyen](/pilotage/envoyer-un-moyen).
- **Un POI planifié** Un POI de la Tournée sans itinéraire actif tant que le Moyen n'y va pas. Un
  POI n'est que dans une Tournée à la fois.
- **Nouveau routage** Répartit des POI entre plusieurs Moyens et propose un ordre de passage pour
  chacun. Rien ne part vers les équipes avant **Appliquer**.

:::

Appliquer une Tournée ne crée pas de Dépêche. Un Moyen sans Dépêche part vers son premier POI
quand quelqu'un touche **Naviguer vers le point suivant**, ou quand il quitte le POI atteint si
l'Opération le permet.

## Activer

Le routage n'a rien à activer. Dans **Paramètres › Autorisations**, trois interrupteurs règlent la
Tournée côté terrain :

- **Choisir son POI** (activé par défaut) : un Membre peut ajouter un POI à sa Tournée.
- **Réordonner sa tournée** (désactivé par défaut) : l'équipage change l'ordre des POI planifiés
  de son Moyen. La Dépêche en cours ne bouge pas.
- **Passer seul au POI suivant** (activé par défaut) : quand le Moyen quitte le POI qu'il a
  atteint, il part vers son premier POI planifié sans que personne ne touche **Naviguer**. Une
  Opération déjà créée garde son réglage.

[Paramètres › Autorisations : Choisir son POI, Réordonner sa tournée et Passer seul au POI suivant, avec leur effet dans l'App Terrain](/img/captures/fr/coordination/poi-suivant-automatique.webp)

### Passer seul au POI suivant

Avec ce réglage, le Moyen reste Actif tant qu'il est sur place.

Il est parti quand une personne de l'équipage est venue à moins de 50 m du POI, puis que chaque
personne a envoyé deux positions de suite à plus de 75 m.

Le serveur fait alors de son premier POI planifié sa nouvelle Dépêche : le Moyen passe En route,
tout l'équipage est prévenu de la nouvelle destination, et le Journal indique un passage
automatique.

- **Naviguer vers le point suivant** reste disponible sur place, pour partir plus tôt.
- Rien ne part en Pause, Hors service, après l'annulation de la Dépêche ou dans une Opération
  clôturée.
- Après **Je suis arrivé** touché de loin, sans être venu à moins de 50 m, rien ne part seul.
- Sans POI planifié au moment du départ, rien ne part. Un POI ajouté ensuite attend **Naviguer**.
- Sans réseau, le téléphone garde l'ancienne destination. Le serveur fait le passage quand les
  positions arrivent, dans l'ordre où elles ont été prises.

## Côté coordination

L'onglet **Routage** montre les Tournées en cours. Préparer, modifier et supprimer une Tournée est
réservé à un Admin ou un Éditeur, tant que l'Opération est ouverte. Les autres rôles consultent
les Tournées et centrent la carte.

::groupe[Préparer]

### :icone[route] Choisir Moyens et POI {#nouveau-routage}

**Nouveau routage** ouvre une fenêtre en deux étapes. La première choisit qui part et où.

1. Dans l'onglet **Routage**, cliquez sur **Nouveau routage**.
2. Cochez les Moyens à gauche. Filtrez au besoin par **Profil**, **Équipe** et **Statut**.
3. Cochez les POI à droite. Le filtre **État** montre **Libres seulement** par défaut.
4. Cliquez sur **Proposer une répartition**.

[Nouveau routage, étape 1 : dix Moyens cochés à gauche, huit POI libres cochés à droite](/img/captures/fr/coordination/nouveau-routage.webp)

**Exemple.** Les dix Moyens disponibles et les huit POI libres, dont Abri de Valcroissant et Col
des Caux.

:::details

La colonne **Tournée actuelle** indique ce que chaque Moyen a déjà à faire. Un Moyen ne peut pas
être coché, et apparaît grisé, quand il est en Pause, Hors service, ou quand sa position n'est
pas connue (**Position inconnue**). Il devient cochable dès que sa position arrive, sans fermer
la fenêtre. Pour qu'il envoie sa position, activez le partage de position dans l'App Terrain de
son équipage.

Les POI ont une recherche par nom ou adresse, un filtre **État** (**Libres seulement**, **Libres
et planifiés**, **Tous**), un filtre par Type et **Dangereux**. Un POI vers lequel un Moyen se
dirige ne peut pas être coché.

À l'ouverture, les Moyens disponibles et les POI libres sont cochés. La case en tête de colonne
coche les lignes affichées ; **Tous les disponibles**, **Tous** et **Aucun** agissent sur la liste
entière. Seules les lignes cochées et affichées partent dans le calcul.

Il faut au moins un Moyen. Sans POI coché, Faufil réordonne les POI que les Moyens cochés ont
déjà.

:::

### :icone[circle-check] Vérifier et appliquer {#vérifier-et-appliquer}

La proposition donne, pour chaque Moyen, l'ordre de passage et les heures estimées.

1. Relisez les Tournées. **Ajouté** et **Déplacé** signalent ce qui change.
2. Pour changer l'ordre, glissez un POI par sa poignée.
3. Cliquez sur **Appliquer**. Les équipages voient leur Tournée dans leur app.

[Les points sont répartis entre les Moyens disponibles, puis la proposition est appliquée](/videos/app-coordination/routage.mp4 "18 secondes, sans son.")

**Exemple.** 4x4 Die reçoit six POI. Local de l'association et Citerne de Laval sont **Déplacé**.

:::details

[Nouveau routage, étape 2 : la proposition par Moyen à gauche, l'aperçu des Tournées sur la carte à droite](/img/captures/fr/coordination/repartition.webp)

Sous les Tournées figurent les Moyens exclus, puis les POI non attribués, chacun avec sa raison
(« en Pause », « position inconnue », « profil sans itinéraire », « aucun itinéraire trouvé »,
« déjà en Dépêche »…). La carte d'aperçu relie les points dans l'ordre proposé : ces traits ne
suivent pas les routes.

Au clavier, Espace ou Entrée prend un POI, les flèches le déplacent, Espace ou Entrée le pose,
Échap annule. Un POI ne change pas de Moyen, et la Dépêche en cours reste en tête. Les heures sont
recalculées pour cet ordre, sans le réoptimiser. **Revenir à l'ordre proposé** annule vos
changements sur ce Moyen.

**Retour à la sélection** conserve vos choix, mais pas l'ordre changé à la main. **Appliquer**
reste grisé si rien ne change. Si une Dépêche ou une Tournée a changé entre-temps, rien n'est
écrit : **Recalculer** refait la proposition.

Les Dépêches en cours ne sont jamais retirées, et un POI épinglé reste à son Moyen. Les POI
planifiés non épinglés d'un Moyen coché peuvent passer à un autre.

Le calcul est fait par le serveur, sur les temps de trajet par la route, en contournant les Zones
Interdite et les POI dangereux. Il équilibre la charge entre les Moyens. Les heures ne comptent
pas le temps passé sur place. Elles sont comptées à plat, même à pied.

:::

::groupe[Suivre]

### :icone[list] Suivre les Tournées {#la-liste}

Chaque Moyen a sa carte dans la liste, et sa Tournée tracée sur la carte.

1. Ouvrez l'onglet **Routage**.
2. Lisez les POI de chaque Moyen, numérotés dans l'ordre de passage.
3. Cliquez sur **Voir les N POI libres** pour ouvrir l'onglet **Points d'intérêt**.

[L'onglet Routage : les Tournées de 4x4 Die, 4x4 Laval et Binôme Laval, dans la liste et sur la carte](/img/captures/fr/coordination/routage.webp "Les itinéraires sont une suggestion.")

**Exemple.** 4x4 Die est **En route** vers Citerne de Sallières, puis a trois POI épinglés.

:::details

- **En route** désigne le POI vers lequel le Moyen se dirige.
- L'épingle signale un POI **épinglé** : ajouté depuis l'App Terrain, ou Dépêche remise en tête
  de liste par un envoi direct vers un autre POI. Un nouveau routage ne le donne pas à un autre
  Moyen.
- L'heure est une estimation. Un tiret indique que l'itinéraire n'est pas connu.
- À pied, la durée d'un trajet tient compte de la montée et de la descente. Si le serveur ne
  connaît pas le relief, elle est comptée à plat.

Le résumé en haut de la liste donne le nombre de Tournées, le nombre de POI et l'heure de fin
estimée.

#### La carte {#la-carte}

Dans cet onglet, chaque Tournée est tracée en entier, avec une couleur par Moyen : trait plein pour
le trajet en cours, pointillés et flèches de sens pour la suite. Ces tracés suivent les routes.
Chaque POI d'une Tournée est un rond de la couleur du Moyen, qui porte son numéro de passage ; les
autres POI sont estompés. Les itinéraires sont une suggestion.

:::

### :icone[pencil] Agir sur une Tournée {#agir-sur-une-tournée}

Le menu **⋯** d'une Tournée l'allonge, la réordonne, la centre ou la supprime.

1. Ouvrez le menu **⋯** de la Tournée.
2. Choisissez **Ajouter des POI à cette Tournée**, **Réordonner**, **Centrer sur la carte** ou
   **Supprimer la Tournée**.

[Le menu ⋯ de la Tournée de 4x4 Die, avec Supprimer la Tournée en rouge](/img/captures/fr/coordination/tournee-menu.webp)

**Exemple.** **Supprimer la Tournée** de 4x4 Die libère ses 3 POI planifiés. Sa Dépêche en cours
continue.

:::details

- **Ajouter des POI à cette Tournée** ouvre Nouveau routage avec ce seul Moyen coché et aucun POI.
- **Réordonner** déplace les POI planifiés avec des flèches, puis **Enregistrer l'ordre**. La
  Dépêche en cours reste en tête.
- **Supprimer la Tournée** se fait sans confirmation : ses POI planifiés redeviennent libres, la
  Dépêche en cours continue.

Dès que le Moyen n'a plus de Dépêche (juste après **Appliquer**, à l'arrivée, ou après un rappel),
le bouton **Naviguer vers le point suivant** apparaît sur sa carte : il fait du premier POI
planifié sa nouvelle Dépêche.

Pendant une Pause, **Naviguer vers le point suivant** est grisé, avec « Moyen en Pause : rien ne
démarre avant la reprise. », et **Ajouter des POI à cette Tournée** aussi.

**Supprimer toutes les Tournées** libère tous les POI planifiés de l'Opération, après
confirmation.

#### Changements automatiques {#changements-automatiques}

Une Tournée change aussi sans geste de la coordination :

- un Moyen passé Hors service ou retiré de l'Opération perd ses POI planifiés ;
- un POI supprimé ou archivé quitte la Tournée ;
- un POI déplacé ou devenu dangereux fait recalculer l'ordre ;
- la clôture de l'Opération ferme toutes les Tournées.

Une Pause garde la Tournée. Chaque changement de Tournée s'inscrit au Journal (« Tournée de VL 1 :
… »).

:::

### :icone[smartphone] Sur un téléphone {#sur-un-téléphone}

Sous 768 pixels de large, **Routage** est dans **Plus**. Le panneau liste les Tournées sous la carte.

1. Touchez **Nouveau routage** : la fenêtre prend tout l'écran.
2. Cochez les Moyens, touchez **Suivant**, puis cochez les POI et touchez **Proposer**.
3. Relisez la proposition, puis touchez **Appliquer**.

[Sur un téléphone, Nouveau routage à l'étape 3 : la proposition pour 4x4 Die et 4x4 Laval, avec Appliquer en bas](/img/captures/fr/coordination/routage-telephone.webp)

**Exemple.** 4x4 Die et 4x4 Laval, quatre POI libres, puis **Appliquer**.

:::details

- En bas de l'écran, **Retour** revient à l'étape précédente et garde vos choix. Le nombre de
  Moyens ou de POI cochés reste affiché.
- **Voir sur la carte** ouvre l'aperçu de la proposition. La croix ramène à la relecture.
- Pour changer l'ordre d'une proposition, touchez **Réordonner**, les flèches à droite du nom du
  Moyen, puis **Monter** ou **Descendre** un POI.
- Fermer la fenêtre après avoir changé un choix demande une confirmation : **Abandonner** perd
  les choix, **Continuer** y revient.
- Dans le panneau, **Réordonner** affiche **Monter** et **Descendre** sur chaque POI planifié.
- Le bouton en bas à gauche de la carte affiche la légende des tracés.

:::

## Côté terrain

### :icone[route] Suivre sa tournée {#suivre-sa-tournée}

Quand votre Moyen a des POI planifiés, la carte trace votre tournée en bleu et la bande **Tournée**
apparaît au-dessus des onglets. Chaque POI porte son numéro, plein pour celui vers lequel vous
roulez.

1. Touchez la bande **Tournée** pour voir le POI en cours puis les suivants, avec la distance, la
   durée et la montée de chaque étape. La carte montre la tournée au-dessus de la liste, puis revient
   où elle était.
2. À l'arrivée, le POI suivant s'affiche en haut de la carte avec son numéro : « Suivant », sa
   distance, sa durée et son nom.
3. Touchez **Naviguer** pour en faire votre destination.

[La tournée tracée sur la carte, la bande Tournée « 7 points · 34,1 km · 23 h 31 », et Abri de Valcroissant en Suivant, avec Naviguer](/img/captures/fr/terrain/tournee.webp "© IGN")

**Exemple.** Arrivé au premier POI, le téléphone propose « Suivant · 860 m · 14 min, Abri de
Valcroissant ».

:::details

La bande donne ce qu'il reste à faire, trajet en cours compris : « 8 points · 12,1 km · 6 h 45 ».
Elle est masquée pendant la navigation, et la carte ne garde alors que le trajet en cours et
l'étape suivante.

Les distances et les durées suivent les chemins, et la durée à pied tient compte de la pente. La
montée d'une étape s'affiche à partir de 20 m. En route, la montée totale n'est pas affichée : celle
du trajet en cours n'est pas connue. Une étape sans chemin est tracée en ligne droite, en pointillés
gris (« Aucun chemin · 550 m en ligne droite »), et le total commence par « Au moins ». Une étape
pas encore calculée n'est pas tracée, sa distance est à vol d'oiseau et la bande n'a pas de total.
Pour un bateau ou un aéronef, rien n'est tracé et les distances sont en ligne droite.

**Ajouté** signale un POI que quelqu'un d'autre a placé dans votre tournée, **Épinglé** un POI qui
reste dans la vôtre.

À l'arrivée, le message « Arrivé à … » s'affiche une fois, que l'arrivée vienne du téléphone, du
serveur ou de **Je suis arrivé**.

**Naviguer** fait du POI suivant votre nouvelle destination et lance la navigation. Sans ce geste,
rien ne part, sauf si l'Opération fait **Passer seul au POI suivant** : le POI suivant devient
votre destination quand vous quittez le POI atteint, et la navigation reprend si elle était lancée
à l'arrivée. Il n'y a pas de bouton pour sauter un POI : retirez-le de votre tournée.

#### Créer sa tournée {#créer-sa-tournée}

Quand votre Moyen n'a pas de tournée, vous pouvez la composer sur la carte, avec les mêmes droits
que pour **Y aller** : un Moyen, un rôle autre qu'Observateur, et **Choisir son POI** activé.

1. Touchez **Ajouter un POI**, puis **Créer une tournée** en bas de la feuille. Depuis la fiche
   d'un POI, **Commencer une tournée** fait de même en partant de ce POI.
2. Touchez les POI dans l'ordre de passage. Chacun prend son numéro, le tracé et le total suivent.
3. Touchez **Terminer**. Les points sont déjà enregistrés : la croix ferme aussi la feuille.

- **Retirer le dernier** retire le dernier point ajouté depuis cette feuille. Un point ajouté avant,
  ou par la coordination, reste.
- **Placer un nouveau point** ouvre la cible et le choix du type. Le POI créé s'ajoute à la suite.
  Ce bouton n'apparaît que si l'Opération vous permet de créer des POI.
- Un POI déjà dans la tournée d'un autre Moyen affiche « Déjà dans une autre tournée » et rien ne
  change.
- Si vous êtes en route vers un POI, il reste en tête et les points s'ajoutent derrière.
- Les points partent l'un après l'autre, dans l'ordre où vous les touchez. Un POI que la
  coordination ajoute pendant ce temps apparaît à sa place.
- Avec un lecteur d'écran, trouvez le POI avec la recherche de la carte, puis touchez **Ajouter à
  la tournée** sur sa fiche.

#### Changer sa tournée {#changer-sa-tournée}

- **Retirer de ma tournée** : le menu **⋯** d'un POI le retire, sans confirmation. Sur le POI
  en cours, il met fin à la Dépêche : le POI suivant attend **Naviguer**. Un POI atteint n'a
  pas de menu. La coordination le voit au Journal.
- **Ajouter à la tournée** : depuis la fiche d'un POI, quand l'Opération autorise **Choisir son
  POI**, place ce POI en dernier dans votre tournée, épinglé. Un POI déjà dans une tournée ne
  peut pas être ajouté.
- **Réorganiser** : proposé seulement si l'Opération l'autorise, à partir de deux POI planifiés.
  Montez ou descendez les POI, puis touchez **Terminé**.
- **Pendant une Pause**, **Naviguer** vers le POI suivant est indisponible. Retirer et
  réorganiser restent possibles.

À la fin de la tournée, la bande et la carte de destination disparaissent.

#### Quand la coordination change la tournée {#quand-la-coordination-change-la-tournée}

Un message **Tournée mise à jour** dit ce qui a changé (POI ajoutés, retirés, ordre modifié), et
le POI suivant affiché suit. Le serveur envoie aussi une notification, sauf sur une instance
auto-hébergée, voir [Messages et
notifications](/app-terrain/notifications#notifications-envoyées-par-le-serveur).

Un Observateur voit la tournée sans aucun bouton.

:::

## Sans réseau

- **Créer une tournée** est grisé, avec « Pas de réseau ».
- **Changer la tournée est refusé.** Ajouter, retirer, réorganiser et passer au POI suivant
  affichent « Pas de liaison : la tournée n'a pas changé ». Rien n'est mis en attente et rien ne
  change à l'écran : réessayez quand la liaison revient.

## Limites et problèmes fréquents

- **L'arrivée ne passe pas seule au POI suivant.** Il faut toucher **Naviguer** sur l'App
  Terrain, ou **Naviguer vers le point suivant** côté coordination. Avec **Passer seul au POI
  suivant**, le passage se fait quand le Moyen quitte le POI.
- **Un Moyen nautique ou aérien est exclu du routage.** Il apparaît avec « profil sans
  itinéraire ».
- **Au plus 100 Moyens et 1 000 POI par calcul.** Au-delà, le calcul échoue avec un message
  générique.
- **Le nombre de POI du résumé compte aussi les Dépêches en cours.**
- **Les distances de la tournée sont à vol d'oiseau.** Pas par la route.
- **La bande compte les POI qui restent.** Pas ceux déjà visités : un POI atteint en sort dès que
  vous partez vers le suivant.
