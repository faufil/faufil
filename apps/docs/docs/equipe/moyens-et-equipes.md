---
title: Moyens et équipes
sidebar_position: 2
icon: users
description: Dire qui est sur le terrain, et avec qui.
motsCles: [voiture, véhicule, camion, ambulance]
share_description: "Créer les moyens suivis sur la carte, leur affecter des personnes et les regrouper en équipes."
gestes: true
hide_table_of_contents: true
---

# Moyens et équipes

## À quoi ça sert

[Pilotage : les Moyens rangés par Équipe à gauche, leurs positions sur la carte à droite](/img/captures/fr/coordination/equipage.webp "Chaque Moyen a une ligne dans la liste et un point sur la carte.")

:::cartes

- **Un Moyen** Un point suivi sur la carte : une personne, un binôme, un véhicule, un drone, un
  poste fixe.
- **Un équipage** Les personnes à bord du Moyen. Il peut n'y avoir personne.
- **Une Équipe** Plusieurs Moyens rangés ensemble, comme les Patrouilles ou les Véhicules. Elle ne
  donne aucun droit.

:::

## Activer

Créer et modifier les Moyens et les Équipes est réservé à l'Admin et à l'Éditeur de l'Opération.
Un Admin agit sur toutes les Organisations, un Éditeur sur la sienne seulement.

Depuis le terrain, chacun peut choisir son premier Moyen ou en changer : c'est autorisé par
défaut. Un Admin le coupe dans **Paramètres › Autorisations**, ligne **Changer de moyen**.

## Côté coordination

::groupe[Préparer]

### :icone[plus] Créer les Moyens {#créer-les-moyens-et-les-équipes}

Un par personne, binôme ou véhicule à suivre.

1. Ouvrez **Paramètres › Moyens et équipes**.
2. Cliquez sur **Créer un moyen**.
3. Donnez un **Nom**, un **Type**, un **Statut** et une **Équipe**, ou **Aucune équipe**.

[La fenêtre Créer un moyen, remplie pour Patrouille Archiane](/img/captures/fr/coordination/creer-un-moyen.webp)

**Exemple.** « Patrouille Archiane », à pied, dans l'équipe Patrouilles.

:::details

Sur la même page, **Créer une équipe** demande un **Nom**.

La liste range les Moyens par Équipe, avec le groupe **Aucune équipe** à la fin s'il contient des
Moyens. Chaque ligne montre le Type, l'**Équipage** (ou **Personne**) et le Statut.

**Rechercher un moyen** cherche dans le nom du Moyen, son Type, son équipage et son Équipe, sans
tenir compte des accents : « gael » trouve le Moyen de Gaël. Seules les Équipes qui ont un
résultat restent affichées. Sans résultat, **Effacer la recherche** remet toute la liste.

Le menu **⋯** d'un Moyen propose **Modifier**, **Déplacer vers** une autre Équipe, et
**Supprimer**. Le menu d'une Équipe propose **Renommer** et **Supprimer**. Supprimer une Équipe
ne supprime pas ses Moyens : ils passent dans **Aucune équipe**.

Vous pouvez aussi créer depuis **Pilotage** : **Modifier**, puis **Nouvelle équipe**, ou
**Ajouter un moyen** dans une Équipe.

:::

### :icone[user-plus] Affecter une personne {#affecter-les-personnes}

Elle monte à bord d'un Moyen, et la carte suit son téléphone.

1. Dans **Pilotage**, cliquez sur **Modifier**.
2. Sur la ligne d'un Moyen, cliquez sur **Affecter une personne**.
3. Tapez un nom, puis choisissez la personne.

[En mode Modifier, une personne est cherchée par son nom puis affectée à un Moyen](/videos/app-coordination/affecter-une-personne.mp4 "14 secondes, sans son.")

**Exemple.** Nina Sabatier est à bord de Patrouille Valcroissant.

:::details

Une personne n'est à bord que d'un seul Moyen à la fois dans une Opération. Dans la liste, celles
déjà à bord d'un autre Moyen portent le nom de ce Moyen : en choisir une la déplace. Hors du mode
Modifier, **Affecter une personne** est dans le menu **…** du Moyen.

Vous pouvez aussi glisser. En mode **Modifier**, les personnes sans Moyen attendent sous
**Membres non affectés**. Glissez une personne :

- **sur un Moyen** : elle rejoint son équipage ;
- **sur Ajouter à l'équipe** ou **Déposer ici : sans équipe** : un Moyen temporaire à pied est
  créé à son nom et lui est affecté.

Une personne déjà à bord se glisse d'un Moyen à l'autre. **Retirer du Moyen** la renvoie parmi
les Membres non affectés.

Sur la ligne d'une personne des Membres non affectés, **Affecter** propose un Moyen, ou **Nouveau
Moyen temporaire**. Tapez un nom pour filtrer la liste. Au clavier, les flèches choisissent,
Entrée valide, Échap ferme.

Quand vous affectez ailleurs une personne qui occupait un Moyen temporaire, ce Moyen est supprimé
s'il n'a aucun historique. S'il en a un, la question **Archiver ce Moyen temporaire ?** propose
**Archiver** ou **Garder**. Un Moyen archivé disparaît des listes, son historique reste.

#### Quand une personne change elle-même de Moyen {#être-prévenu-dun-changement-de-moyen}

Rien n'est à valider. Un message vous prévient : « Camille passe de VSAV 1 à VSAV 2 », ou
« Camille a rejoint VSAV 2 » pour un premier Moyen. **Pilotage** se met à jour, et le Journal
note le changement au nom de la personne.

:::

### :icone[upload] En créer plusieurs d'un coup

Depuis une opération passée, ou depuis un tableur.

1. Dans **Paramètres › Moyens et équipes**, cliquez sur **Ajouter plusieurs moyens**.
2. Choisissez **Depuis une opération** ou **Depuis un fichier**.
3. Cochez les Moyens à ajouter, puis validez : **Reprendre 12 moyens** ou **Importer 38 moyens**.

[L'aperçu avant l'import : quatre Moyens cochés, un déjà présent](/img/captures/fr/coordination/importer-des-moyens.webp)

**Exemple.** Les Patrouilles de la veille précédente reviennent pour « Veille du massif,
Glandasse », avec leur Type et leur Équipe.

:::details

#### Depuis une opération {#reprendre-les-moyens-dune-opération-précédente}

Un Moyen appartient pour toujours à son Opération et à son Organisation : le même véhicule dans
deux Opérations donne deux Moyens. Pour ne pas les recréer un par un, reprenez-les d'une
Opération précédente.

**Depuis une opération** copie des Moyens de votre Organisation depuis une Opération dont vous
êtes membre. Choisissez l'**Opération** : la plus récente est proposée. La case d'une Équipe coche
tous ses Moyens. Un Moyen qui porte déjà le même nom dans cette Opération est marqué **Déjà
présent** et n'est pas coché.

[La reprise des Moyens d'une opération précédente, rangés par Équipe](/img/captures/fr/coordination/reprendre-des-moyens.webp)

Un Admin qui gère plusieurs Organisations choisit d'abord l'**Organisation**. Quand aucune
Opération précédente n'a de Moyen à reprendre, la fenêtre affiche **Aucune opération précédente**.
Si la liste est vide, **Ajouter plusieurs moyens** est aussi proposé au milieu de la page.

Chaque Moyen repris garde son nom, son Type et son Équipe. Un Type ou une Équipe qui manque dans
cette Opération est créé. Le Moyen arrive **Disponible**, sans équipage ni position, et n'a plus
de lien avec l'original : le renommer ou le supprimer ne touche pas l'autre. Les Moyens
temporaires, les Moyens archivés et les Faux Moyens ne sont pas proposés. Le Journal note une
seule ligne, du type : 12 moyens repris de « Comptage de janvier ».

#### Depuis un fichier {#importer-des-moyens-depuis-un-fichier}

1. Déposez ou choisissez le fichier. **Télécharger un modèle** donne un CSV avec les colonnes
   `Nom`, `Type` et `Équipe` et deux lignes d'exemple. Pour un classeur à plusieurs feuilles,
   choisissez la **Feuille**.
2. Vérifiez les colonnes **Nom**, **Type** et **Équipe**. Elles sont reconnues par leur titre, en
   français ou en anglais, sans tenir compte des accents ni des majuscules. Seul le Nom est
   obligatoire. Décochez **La première ligne contient les titres** si le fichier n'en a pas.
3. Pour chaque valeur de Type qu'aucun Type de l'Opération ne porte, choisissez un Type, ou **Ne
   pas importer**. Rien n'est choisi pour vous. Sans colonne Type, un seul choix vaut pour tout le
   fichier.
4. Vérifiez l'aperçu. Une ligne en erreur ne peut pas être cochée et montre son numéro de ligne
   dans le fichier : **Nom vide**, **Nom trop long** (plus de 100 caractères) ou **Type à
   choisir**. Un Moyen qui porte déjà le même nom dans cette Opération est marqué **Déjà
   présent**, un nom répété dans le fichier **En double dans le fichier** : ils ne sont pas cochés,
   vous pouvez les cocher.
5. Cliquez sur **Importer 38 moyens**. Le message indique le nombre de Moyens importés et de lignes
   ignorées.

Le fichier est un `.xlsx` ou un `.csv` de 2 Mo et 500 lignes au plus. Un CSV peut être séparé par
`;`, `,` ou une tabulation, en UTF-8 ou dans l'encodage d'Excel en français. Pour un `.xls`,
enregistrez le fichier en `.xlsx` ou en `.csv` depuis votre tableur. Une cellule calculée donne sa
valeur affichée. Le fichier est lu dans votre navigateur : le serveur ne reçoit que les lignes
cochées.

Une Équipe qui manque dans l'Opération est créée. Le Moyen arrive **Disponible**, sans équipage
ni position. Le Journal note une seule ligne, du type : 38 moyens importés depuis un fichier.

:::

::groupe[Suivre]

### :icone[list] Lire la liste des Moyens {#la-carte-dun-moyen}

Une ligne par Moyen dans **Pilotage**, avec son statut, sa batterie et l'âge de sa position.

:::reperes

- **Moins de 10 minutes, en gris** La position est récente.
- **De 10 minutes à 1 heure, en ambre** Le téléphone n'a peut-être plus de réseau.
- **Plus d'une heure, en rouge** Essayez de joindre la personne.

:::

[La liste des Moyens : 4x4 Laval vu il y a 18 minutes, VTT de liaison vu il y a 1 heure](/img/captures/fr/coordination/dernier-contact.webp)

**Exemple.** VTT de liaison affiche **Vu il y a 1 h** en rouge : la coordination appelle son
équipage.

:::details

Chaque Moyen tient sur deux lignes, avec un liseré à la couleur de son statut sur le bord gauche.

- **Ligne 1** : le nom, le nombre de messages non lus, les photos de l'équipage, puis le chevron
  qui le déplie (absent pour un Moyen sans équipage). Jusqu'à 3 personnes, chacune a sa photo ;
  au-delà, 2 photos puis « +N ». Une personne sans photo apparaît par ses initiales. Survolez les
  photos pour lire les noms. Au survol, la carte passe en gris clair ; **Localiser** et « … »
  prennent la place des photos. Sur un écran tactile, « … » reste affiché à côté des photos
  et son menu commence par **Localiser**. Déplié, l'équipage montre la photo de chacun.
- **Ligne 2** : la Sortie en solo s'il y en a une, le statut, puis ce que le statut appelle.
  - **En route** : la destination, la distance et l'heure d'arrivée estimée (« 1,2 km · 8 min »).
    Sans itinéraire calculé, la distance est annoncée à vol d'oiseau (« ~1,2 km ») et sans durée.
  - **Actif** sur un POI : le POI et le temps passé sur place.
  - **Disponible** : la batterie la plus basse de l'équipage (en ambre sous 25 %).
  - **Indisponible** et **Hors service** : **Vu il y a…**, voir plus bas.
  - Un Moyen où personne n'est affecté : **Sans utilisateur**, après le statut, qu'il ait une
    position ou non. Une destination ou une Alerte passe avant.

Passez la souris sur la ligne 2 pour lire la même information en une phrase.

Dans **Messages**, le fil d'un Moyen sans utilisateur l'indique sous son nom, et au-dessus du
champ : **Sans utilisateur. Personne ne lira ce message dans l'app.** Le message part quand même.

Au survol, un rond apparaît au coin de l'icône du Moyen. Un clic sur le Moyen ou sur ce rond le
sélectionne : le rond devient vert et coché, et la carte du Moyen passe en vert pâle. Au clavier,
Tab atteint le rond et Espace le coche. La liste n'estompe aucun Moyen, seule la carte
géographique estompe les autres.

**Moyen en Alerte.** Tant qu'une Alerte SOS, Check-in manqué ou Signal perdu est ouverte sur un
Moyen, sa carte prend un fond rouge clair, sans bordure, et la sélection d'un autre Moyen ne
l'estompe pas sur la carte géographique. La ligne 2 commence par une pastille rouge (« SOS ·
2 min », « Check-in manqué · 18 min », « Signal perdu · 32 min »), dont la durée compte depuis
l'ouverture de l'Alerte. Elle remplace la puce de Sortie en solo et le **Vu il y a…**. Une Alerte
de batterie faible ne change pas la carte. La pastille s'atteint au clavier et son infobulle donne
la phrase complète, avec la dernière position. Voir [Alertes et responsables](/securite/alertes).

Dans l'en-tête d'une Équipe, « X dispo sur N » compte les Moyens Disponibles. Une Équipe sans
Moyen n'apparaît qu'en mode Modifier. Dans un équipage déplié, un point et une heure en ambre
signalent une position de plus de 10 minutes, et la batterie passe en ambre sous 25 %.

#### Suivre le dernier contact {#suivre-le-dernier-contact}

La carte d'un Moyen affiche **Vu il y a…** dès que sa dernière position a plus de 2 minutes :
gris jusqu'à 10 minutes, ambre de 10 minutes à 1 heure, rouge au-delà.

À partir de 10 minutes, **Vu il y a…** remplace la distance et l'heure d'arrivée d'un trajet,
ainsi que la batterie. La destination reste affichée. Un Moyen Indisponible ou Hors service
n'affiche que **Vu il y a…**, toujours en gris. Pendant une Alerte, la pastille de l'Alerte prend
sa place.

#### Affichage compact {#affichage-compact}

Dans le menu « ⋯ » en haut du panneau, **Affichage compact** réduit chaque Moyen à une ligne :
la couleur du statut, le nom, l'heure d'arrivée estimée d'un Moyen En route qui a un itinéraire,
le contact et le statut. Une pastille d'Alerte y prend la place des colonnes ETA, Contact et
Statut. Le même menu déplie ou replie tous les équipages, et **Aide sur les positions** explique
la fraîcheur d'une position. Un Moyen où personne n'est affecté porte le pictogramme
« Sans utilisateur » après son nom.

[L'affichage compact : une ligne par Moyen, avec le contact et le statut](/img/captures/fr/coordination/vue-compacte.webp)

La colonne **Contact** donne l'âge de la dernière position (« 14 m », « 2 h ») : gris, puis ambre
dès 10 minutes, rouge dès 1 heure, et toujours gris pour un Moyen Indisponible ou Hors service.
Pendant une Sortie en solo, elle donne le temps restant avant le check-in, ou le retard
(« +3 m ») ; pendant une absence de réseau annoncée, un réseau barré et l'heure de fin.

Un clic sur la ligne sélectionne le Moyen, et le survol montre **Localiser** et « … ».
L'équipage ne se déplie pas. **Affichage détaillé**, dans le même menu, revient à l'affichage
habituel, et le navigateur retient votre choix. **Modifier** repasse en affichage détaillé le
temps de l'édition.

:::

### :icone[smartphone] La liste sur un téléphone {#sur-un-téléphone}

Sous 768 pixels de large, chaque Moyen tient sur une ligne : son pictogramme, son nom, puis la
ligne 2 décrite plus haut. Le nombre de messages non lus de son fil est à droite.

Touchez la ligne pour ouvrir la fiche du Moyen, où se trouvent **Localiser** et « … ». Un Moyen
touché sur la carte ouvre aussi sa fiche.

Les statuts sont des pastilles avec leur nombre, sur une ligne qui défile. Touchez-en une pour
filtrer la liste.

Le menu « … » du panneau contient **Filtres**, qui ouvre la recherche, **Ajouter des personnes** et
**Modifier**. Il n'y a pas d'affichage compact sur un téléphone.

**Sélectionner** ajoute une case devant chaque Moyen et chaque Équipe. Touchez une ligne, ou un
Moyen sur la carte, pour le cocher.

La barre du bas affiche alors le nombre de Moyens choisis, **Envoyer vers un POI**, **Statut** et
« … » pour les autres actions groupées. **Terminer**, ou le bouton retour du navigateur, vide la
sélection et rend les onglets.

**Modifier** agrandit le panneau en plein écran. Rien ne se fait par glisser-déposer : un bouton
affecte une personne, un autre change le Moyen d'Équipe.

### :icone[panel-left] Ouvrir la fiche d'un Moyen {#la-fiche-dun-moyen}

Dans le menu « … » d'un Moyen, ou d'un clic droit sur la carte, choisissez **Voir la fiche**. La
fiche prend la place de la liste et les autres Moyens s'estompent sur la carte.

[La fiche de 4x4 Die : sa destination, les points suivants de sa Tournée, sa position et son équipage](/img/captures/fr/coordination/fiche-moyen.webp)

**Exemple.** 4x4 Die roule vers la Citerne de Sallières. Sa fiche donne son heure d'arrivée, puis
les deux citernes suivantes de sa Tournée.

:::details

La carte garde sa taille. Les Moyens en Alerte ne s'estompent pas. Si le Moyen est hors de
l'écran, la carte se déplace jusqu'à lui sans changer de zoom.

**← Pilotage**, ou le bouton Précédent du navigateur, ramène à la liste avec ses filtres.
L'adresse de la page ouvre la même fiche : copiez-la pour l'envoyer à un autre membre de
l'opération.

En haut de la fiche : le type, l'Équipe, le statut (un Admin ou un Éditeur le change d'un clic),
puis **Envoyer**, **Message**, **Localiser** et le même menu « … » que dans la liste.

#### « Maintenant » {#ce-que-montre-maintenant}

L'onglet se met à jour en direct. Chaque bloc n'apparaît que s'il s'applique au Moyen, dans cet
ordre :

- En premier, ce qui presse : une Alerte ouverte, en rouge, avec **Prendre en charge** et **Dépêcher un
  Moyen** ; une position de plus de 10 minutes, en ambre, avec la batterie la plus basse de
  l'équipage ; une Pause.
- **Destination** : l'heure d'arrivée estimée, la distance restante, l'avancement, l'heure de
  départ et l'heure où l'équipage l'a vue. Une fois arrivé : **Sur place**, et depuis quand.
- **Sortie en solo** : le prochain et le dernier check-in, la fin prévue, et **Terminer**.
- **Points suivants** de la Tournée, avec **Envoyer au point suivant** et **Voir le routage**.
- **Position** : son âge, sa précision, la vitesse et les coordonnées, à copier. Sans position :
  **Placer sur la carte**. Pendant une Pause, seule l'heure de la dernière position.
- **Équipage** : chaque personne à bord, depuis quand, et sa batterie. Personne n'est affecté :
  **Sans utilisateur**. **Affecter une personne** est à droite du titre.
- **Dernier message**, avec **Répondre**.
- **Dernier trajet** : sa destination, ses heures, sa distance et sa durée. Il n'apparaît pas
  pendant que le Moyen est en route. **Voir le trajet** ouvre l'onglet « Trajets ».

#### Placer par coordonnées {#placer-par-coordonnées}

Une position lue à la radio ou reçue par SMS place le Moyen sur la carte.

1. Dans le menu **⋯** du Moyen, cliquez sur **Placer par coordonnées**.
2. Tapez ou collez les coordonnées. Le format reconnu s'affiche sous le champ, et le point sur la
   carte de la fenêtre.
3. Réglez **Relevé à** et **Reçue par**, puis cliquez sur **Placer le Moyen**.

**Exemple.** Patrouille Valcroissant annonce « 31T 691763 4956824 » à la radio à 15 h 08. La
fenêtre indique **À 1,2 km de sa dernière position**.

Six formats sont reconnus : degrés décimaux, degrés et minutes, degrés minutes secondes, UTM,
MGRS et Lambert 93. **Format** en impose un. Une saisie qui se lit de deux façons, un UTM sans
lettre de bande par exemple, demande de choisir la bonne lecture.

**Relevé à** vaut l'heure actuelle à l'ouverture. Une heure plus tardive que maintenant est prise
pour celle de la veille. Une position plus ancienne que celle de la carte ne déplace pas le
Moyen : elle entre dans son historique et au Journal, et la fenêtre le dit avant l'envoi.

Seuls les Admin, et les Éditeurs pour les Moyens de leur Organisation, ont cette commande. Elle
n'existe pas sur une Opération clôturée. Elle ne demande aucun numéro pour les SMS.

#### « Trajets » {#ce-que-montre-trajets}

Un Trajet est un déplacement du Moyen, lu dans ses positions. Une Dépêche fait un seul Trajet, de
son envoi à l'arrivée ou à son annulation, arrêts compris. Hors Dépêche, un Trajet commence quand
le Moyen se met à bouger et finit au premier arrêt de 5 minutes. Il s'affiche alors **Sans
destination**.

L'onglet liste les Trajets du jour, du plus récent au plus ancien, avec leurs heures, leur distance
et leur durée. **Jour précédent** charge la veille. Le dernier Trajet est ouvert et dessiné sur la
carte, qui se cadre sur lui. Un clic sur un autre Trajet l'ouvre à sa place.

Un Trajet ouvert donne son départ, ses arrêts et leur durée, les moments **Sans position**, puis son
arrivée. S'il y a eu un itinéraire, la ligne **Prévu** donne sa distance et sa durée.

Sur la carte :

- le trait plein est le chemin suivi, à la couleur du statut En route pour une Dépêche, Disponible
  sinon ;
- le pointillé de la même couleur relie deux positions entre lesquelles le Moyen n'a rien envoyé :
  son chemin réel n'est pas connu ;
- les tirets gris sont l'itinéraire prévu ;
- une étiquette donne l'heure du départ, de chaque arrêt et de l'arrivée.

Un Trajet en cours s'allonge à chaque position reçue. Pour un Trajet passé, le Moyen s'estompe sur
la carte. **Tout afficher sur la carte** dessine tous les Trajets de la liste. Quand vous quittez
l'onglet, le dessin disparaît et la Trace du Moyen revient si elle était affichée.

#### « Historique » {#ce-que-montre-historique}

L'onglet montre la journée du Moyen et où il était à une heure donnée.

En haut, une bande montre les statuts du jour, chacun à sa couleur, avec les heures dessous.
Survolez un segment, ou atteignez-le au clavier, pour lire le statut et ses heures.

Dessous, la liste des événements, du plus récent au plus ancien, avec un titre par jour : envois
vers une destination, arrivées, statuts, messages, montées et descentes de l'équipage. Chaque ligne
donne l'heure et, quand on le sait, qui a fait le geste. La suite se charge quand vous descendez. Un
nouvel événement arrive en tête sans déplacer ce que vous lisez.

Les filtres **Destinations**, **Statuts**, **Messages** et **Équipage** ne gardent qu'un genre
d'événement. **Tout** les montre tous, avec aussi la création du Moyen, les Alertes et les Sorties
en solo.

Sur la carte, les Trajets du jour sont dessinés d'un trait léger. Cliquez sur un événement pour voir
où était le Moyen à cette heure : **Ici à 13:32** marque sa position. Si la dernière position connue
avait alors plus de 5 minutes, l'étiquette dit **Dernière position à 13:14**. Avant la première
position du Moyen, rien ne s'affiche sur la carte. Un nouveau clic sur la ligne efface le repère.

**Exemple.** Le Binôme Laval a signalé de la fumée en fin d'après-midi. La coordination ouvre
« Historique », choisit **Messages**, puis clique sur le message de 15:32 : la carte montre l'endroit
d'où l'équipage l'a envoyé. **Ouvrir le fil** sous le message ouvre la conversation avec le Moyen.

Un Observateur voit la fiche sans bouton d'action, sans dernier trajet et sans les onglets
« Trajets » et « Historique ». Un Membre ou un Acteur ne voit que les actions qu'il a le droit de
faire. Sur une opération clôturée, la fiche n'a que les onglets « Trajets » et « Historique », sur le
jour de la clôture. La fiche n'existe pas sur un lien public.

:::

### :icone[user] Ouvrir la fiche d'une personne {#la-fiche-dune-personne}

Dans l'équipage d'un Moyen, ouvrez le menu « … » d'une personne et choisissez **Voir la fiche**.
Dans la fiche d'un Moyen, cliquez sur une personne de l'équipage.

La fiche d'une personne donne :

- son nom, son Rôle dans l'opération et son adresse e-mail ;
- **Téléphone** : l'âge de sa dernière position, sa précision et la batterie, puis une courbe de
  la batterie depuis la première position. **Voir les positions** ouvre la fenêtre **Positions
  enregistrées** du Moyen ;
- **Moyens de l'opération** : les Moyens où la personne a été affectée, avec les heures. Un clic
  ouvre la fiche du Moyen.

**Changer de moyen** affecte la personne à un autre Moyen sans la faire glisser.

:::details

Le bouton en haut de la fiche porte le nom du Moyen et ramène à sa fiche. Si la personne est
retirée de l'opération, la fiche du Moyen revient.

Sans position, la fiche affiche **Aucune position reçue**. Si le téléphone ne donne pas sa
batterie, la ligne Batterie n'apparaît pas.

Seuls un Admin et un Éditeur voient l'adresse e-mail et la courbe de la batterie. Un Observateur
voit le nom, le Rôle et **Téléphone**, sans la courbe. **Changer de moyen** suit les droits du
glisser-déposer.

:::

### :icone[smartphone] La fiche sur un téléphone {#la-fiche-sur-un-téléphone}

Sous 768 pixels de large, touchez un Moyen dans la liste ou sur la carte : sa fiche s'ouvre dans
le panneau, à mi-hauteur, au-dessus de la carte.

1. En haut : le nom du Moyen, son Équipe et l'âge de sa dernière position. **Envoyer** choisit un
   POI dans la liste, en plein écran, avec la recherche. Pendant un envoi, le bouton devient
   **Changer de POI**.
2. Dessous, une ligne par élément : le statut (touchez-le pour le changer), la destination avec
   **Annuler**, l'équipage, puis la batterie la plus basse à bord.
3. Touchez une personne pour ouvrir sa fiche, à la même place. Le bouton en haut ramène au Moyen.
4. La croix, ou le retour du navigateur, ramène à la liste.

**Exemple.** Binôme Laval marche vers la Fumée aperçue, bois de Laval. Sa fiche donne la distance
et la durée qui restent. **Changer de POI** l'envoie ailleurs, **Annuler** arrête l'envoi.

:::details

- **Affecter une personne**, à droite de « Équipage », ajoute une personne au Moyen. Sur la ligne
  d'une personne, **Retirer du Moyen** la retire. Ces deux boutons remplacent le glisser-déposer et
  suivent ses droits.
- Choisir un trajet dans « Trajets » ramène le panneau à mi-hauteur et cadre le trajet dans la
  partie visible de la carte.
- La ligne Batterie donne le nom de la personne quand plusieurs téléphones envoient leur batterie.
  La batterie de chacun est sur sa fiche.

:::

### :icone[list-filter] Retrouver un Moyen {#filtrer-les-moyens}

Par son nom, une personne à bord, son Équipe ou son statut.

1. Cliquez sur **Filtres**, en haut de **Pilotage**.
2. Tapez un nom dans **Moyen, équipe ou personne**, ou cliquez sur un statut.
3. Pour revenir à la liste entière, cliquez sur **Tout afficher**, en bas de la liste.

[Les filtres ouverts : trois Moyens En route restent dans la liste](/img/captures/fr/coordination/filtres.webp)

**Exemple.** Cliquez sur **En route** : il reste Binôme Laval, 4x4 Die et 4x4 Laval.

:::details

La zone des filtres est masquée à l'ouverture du panneau. Le champ cherche dans le nom du Moyen,
les noms de son équipage et le nom de son Équipe, sans tenir compte des majuscules ni des
accents. Sous le champ, une puce par statut de l'opération donne l'effectif de ce statut.
Plusieurs puces s'additionnent et se combinent avec le champ. Échap dans le champ vide masque la
zone.

Masquer la zone garde le filtre. Le bouton **Filtres** prend alors une bordure verte et le nombre
de filtres actifs : un par statut choisi, un pour le texte.

Les Moyens écartés disparaissent de la liste (une Équipe sans Moyen retenu aussi) et restent
visibles, estompés, sur la carte. La ligne « N moyens masqués · Tout afficher » efface le filtre.
Une alerte sur un Moyen masqué reste dans le bandeau d'alertes. Le filtre se perd quand vous
quittez le panneau et ne s'applique pas en mode Modifier.

Pour envoyer les Moyens sélectionnés vers un POI, voir
[Envoyer un moyen](/pilotage/envoyer-un-moyen#envoyer-vers-un-poi).

:::

### :icone[locate-fixed] Voir une position estimée {#voir-la-position-estimée}

Quand un téléphone ne répond plus, la carte montre où le Moyen se trouve peut-être.

1. Ouvrez le panneau des réglages de la carte.
2. Cochez **Afficher la position estimée**. Le navigateur retient votre choix.

[Le point fantôme de Patrouille col des Caux, estimé, vu il y a 14 minutes](/img/captures/fr/coordination/position-estimee.webp)

**Exemple.** Patrouille col des Caux n'envoie plus rien depuis 14 minutes : son point fantôme
continue vers le Col des Caux.

:::details

L'estimation commence 2 minutes après la dernière position. Elle s'arrête après 1 heure pour un
véhicule, 3 heures à pied, et s'efface dès qu'une nouvelle position arrive. L'organisation
propriétaire de l'opération peut changer ces durées dans
[**Réglages**](/app-coordination/administration). Un Moyen Indisponible ou Hors service n'en a pas,
et le Rejeu n'en montre aucune.

- **Le point fantôme** reprend la forme et l'icône du Moyen, en blanc avec un contour en
  pointillé. Avec un itinéraire, il le suit à la vitesse moyenne du Moyen depuis son départ et
  s'arrête à la destination. Sans itinéraire, il avance en ligne droite dans la dernière
  direction, à la dernière vitesse, relié à la dernière position par un pointillé. Au survol
  et à la sélection, une étiquette indique **Estimé, vu il y a…**. Un clic sélectionne le Moyen.
- **La zone théorique** couvre ce que le Moyen a pu atteindre depuis sa dernière position. Elle
  s'affiche au survol et à la sélection d'un Moyen sans itinéraire, et tout le temps pour un
  Moyen en Alerte.

Le marqueur du Moyen reste à sa dernière position reçue. L'estimation n'entre ni dans la Trace,
ni dans l'arrivée, ni dans les Alertes.

#### La position d'un Moyen à plusieurs téléphones {#la-position-dun-moyen-à-plusieurs-téléphones}

Quand plusieurs personnes ou balises alimentent un Moyen, sa position se calcule à partir de la
place de chacune.

- **Équipage réuni** : la position est la moyenne des positions reçues. Quand le Moyen se
  déplace, une position ancienne compte moins qu'une position récente.
- **Équipage dispersé** : deux personnes sont trop loin l'une de l'autre pour être au même
  endroit, compte tenu de la précision de leur GPS et du temps entre leurs positions. La position
  est le centre de leurs places, sans direction ni vitesse. Si elle s'écarte de l'itinéraire,
  celui-ci n'est pas recalculé.

Un téléphone qui a 2 minutes de retard sur le dernier envoi de l'équipage :

- ne compte plus s'il était avec les autres ;
- garde sa dernière place pendant 30 minutes s'il était à l'écart, puis ne compte plus.

Une balise retirée du Moyen ne garde pas sa place.

Quand l'équipage est dispersé, le centre peut se trouver là où il n'y a personne. Le serveur
regarde alors la position de chacun :

- le Moyen arrive au POI dès qu'une personne est à 50 m ou moins ;
- avec **Passer seul au POI suivant**, il quitte le POI quand la dernière personne est partie. Un
  téléphone muet resté sur place le retient 30 minutes au plus ;
- un SOS donne la position et la batterie de la personne qui l'envoie.

#### Voir un équipage dispersé {#voir-un-équipage-dispersé}

Dans le panneau des réglages de la carte, sous **Équipage dispersé**, choisissez **Forme** ou
**Point**. Le navigateur retient votre choix. **Forme** est choisi au départ.

- **Forme** : un rond par personne, avec ses initiales, ou une icône pour une balise. Deux
  personnes sont reliées par un trait, trois ou plus par une forme qui les entoure. Le marqueur
  du Moyen reste au centre. Au survol d'un rond, le nom complet s'affiche. Un clic sélectionne
  le Moyen.
- **Point** : le centre seul. L'étiquette du Moyen ajoute **dispersé**.

Une personne dont le téléphone ne répond plus garde sa dernière place, avec un contour en
pointillé et **Vu il y a…**. La forme suit chaque nouvelle position, sans recharger la page.
Quand l'équipage se retrouve, il ne reste que le marqueur du Moyen. **Localiser** cadre
toutes les places en **Forme**. Un Moyen dispersé n'a pas de position estimée, et le Rejeu
ne montre pas la forme.

:::

## Côté terrain

### :icone[user] Voir son Moyen {#voir-son-affectation}

L'onglet **Moi** montre votre Moyen, votre statut et qui est sur le terrain.

[L'onglet Moi : Patrouille Valcroissant et les autres Moyens sur le terrain](/img/captures/fr/terrain/moi.webp)

**Exemple.** Vous êtes dans Patrouille Valcroissant, équipe Patrouilles.

:::details

La carte de votre Moyen donne son nom, son Type et son Équipe, les autres personnes à bord et
votre statut. Sans Moyen, elle affiche **Aucun Moyen affecté** et le bouton
**Choisir un Moyen**. Si l'Opération ne permet pas le changement de Moyen, elle affiche **Aucun
Moyen affecté. Demandez au Coordinateur de vous en affecter un.** Un Observateur voit seulement
**Aucun Moyen affecté.**

Plus bas, **Sur le terrain** liste les autres Moyens occupés de votre Organisation, ceux qui ont
au moins une personne à bord, groupés par Équipe : **Votre équipe** d'abord, **Sans équipe** à la
fin. Votre propre Moyen n'y est pas répété. Toucher une ligne centre la carte sur ce Moyen ; sans
position, la ligne affiche **Sans position**.

:::

### :icone[circle-check] Choisir un Moyen {#choisir-son-premier-moyen}

Au début, si la coordination ne vous en a pas donné.

1. Touchez **Choisir un Moyen**, sur la Carte, dans **Moi** ou dans **Messages**.
2. Touchez un Moyen, puis **Rejoindre**.

[La liste Choisir un Moyen, avec le Type, le statut et l'équipage de chaque Moyen](/img/captures/fr/terrain/choisir-un-moyen.webp)

**Exemple.** Gaël Morin touche Patrouille Romeyer, puis **Rejoindre**.

:::details

Ce bouton n'apparaît que si l'Opération le permet. Chaque Moyen de la liste montre son Type, son
statut et les personnes déjà à bord.

L'affectation est immédiate : vous pouvez écrire à la coordination tout de suite. La liste
propose les Moyens de votre Organisation dans l'Opération, ni Indisponibles ni Hors service.
Sans Moyen à proposer, elle affiche **Aucun Moyen disponible.** Si l'Opération ne le permet
pas, la Carte affiche **Aucun Moyen affecté. Demandez au Coordinateur.**

:::

### :icone[user-plus] Créer le sien {#créer-son-moyen}

Si aucun Moyen de la liste ne convient, ou si elle est vide.

1. Dans la liste **Choisir un Moyen**, touchez **Créer mon Moyen**.
2. Gardez ou changez le **Nom**, prérempli avec le vôtre, et choisissez un **Type**.
3. Touchez **Créer**.

[Le formulaire Créer mon Moyen : le nom Lucie Ferrand prérempli, le type Patrouille à pied](/img/captures/fr/terrain/creer-mon-moyen.webp "© IGN")

**Exemple.** Lucie Ferrand garde son nom, choisit Patrouille à pied et touche **Créer**.

:::details

Vous êtes affecté au nouveau Moyen tout de suite. Il appartient à votre Organisation, rejoint
son Équipe si elle n'en a qu'une, et apparaît aussitôt dans l'App Coordination. D'autres
personnes de votre Organisation peuvent le rejoindre.

C'est un Moyen temporaire : quand la dernière personne le quitte, il est supprimé s'il n'a aucun
historique. Le geste demande du réseau et n'existe que sans Moyen affecté. En cas d'échec, l'app
affiche **« Le Moyen n'a pas pu être créé. Réessayez. »** et garde ce que vous avez saisi.

:::

### :icone[arrow-left-right] Changer de Moyen {#changer-de-moyen}

Par exemple en montant dans un autre véhicule.

1. Dans **Moi**, touchez **Changer de Moyen**, puis choisissez un Moyen dans la liste.
2. Confirmez **Basculer sur…** avec **Confirmer**.

[La confirmation Basculer sur Binôme Laval, au-dessus de l'onglet Moi](/img/captures/fr/terrain/changer-de-moyen.webp)

**Exemple.** Nina Sabatier quitte Patrouille Valcroissant pour rejoindre Binôme Laval.

:::details

Ce bouton n'apparaît que si l'Opération le permet. Le changement est immédiat, sans validation.
Votre ancienne affectation se termine, la nouvelle commence, et la coordination est prévenue.

La liste ne propose que les Moyens de votre Organisation qui ne sont ni Indisponibles ni Hors
service. Un Moyen qui a déjà un équipage peut être choisi : vous le rejoignez.

:::

## Sans réseau

- **Sans réseau, je ne peux pas changer de Moyen.** **Changer de Moyen** demande du réseau. L'app
  affiche **« Aucune connexion au serveur pour l'instant. Réessayez une fois la Liaison
  rétablie. »**
- **Sans réseau, je ne peux pas choisir de Moyen.** **Choisir un Moyen** demande aussi du réseau.
  L'app affiche **« Pas de réseau. Réessayez plus tard. »**
- **L'app me dit que le Moyen n'est plus disponible.** Il est passé Indisponible ou Hors service
  depuis l'ouverture de la liste. L'app affiche par exemple **« VTT 2 n'est plus disponible. »**
  et propose **Choisir un autre Moyen**.
- **À la coordination, un Moyen ne bouge plus.** Son téléphone n'a peut-être plus de réseau. Le
  Moyen garde sa dernière position, et **Vu il y a…** vieillit.

## Limites et problèmes fréquents

- **Menu ⋯ réduit sur le Moyen d'une autre Organisation.** Un Éditeur n'y garde que **Message**,
  **Envoyer vers un POI**, **Annuler la destination**, la Sortie en solo et **Positions
  enregistrées**. Le reste revient aux Admins et aux Éditeurs de son Organisation.
- **« Aucune équipe » ou « Sans équipe » ?** Les deux désignent le même groupe. **Paramètres ›
  Moyens et équipes**, la fenêtre **Créer un moyen** et **Reprendre des moyens** disent
  **Aucune équipe**. **Pilotage**, **Nouveau routage** et l'App Terrain disent **Sans équipe**.
- **Je suis sorti de l'opération, mais mon Moyen est encore là.** **Sortir de l'Opération**
  depuis l'App Terrain ne libère pas le Moyen : il passe Indisponible et la personne reste à bord.
  Voir [Statuts et pause](/equipe/statuts-et-pause).
- **Je n'ai pas le bouton « Changer de Moyen ».** L'Opération ne le permet pas. Demandez à la
  coordination de vous affecter, ou à un Admin de l'autoriser.
- **Je ne peux pas renommer le Moyen que j'ai créé.** Un Moyen créé avec **Créer mon Moyen** ne se
  modifie pas depuis le téléphone : la coordination le renomme ou change son Type depuis l'App
  Coordination.
- **Mon ancien Moyen temporaire est resté dans la liste.** Quitter un Moyen temporaire par
  **Changer de Moyen** le supprime s'il n'a aucun historique et plus personne à bord. S'il a un
  historique, il reste dans la liste.
- **La question « Archiver ce Moyen temporaire ? » n'apparaît pas.** Elle n'apparaît qu'à une
  affectation faite par la coordination, pas quand la personne change elle-même de Moyen.
- **Dans les Autorisations, je n'ai pas d'interrupteur Changer de moyen.** Un Éditeur y lit
  **Autorisé** ou **Interdit**. Seul un Admin change ce réglage.
- **La position estimée est loin de la réalité.** Sans itinéraire, elle avance en ligne droite et
  ignore les routes : le point fantôme ne s'arrête qu'au bord de la zone théorique.
- **Le Moyen est sorti de la zone théorique.** La zone suppose un déplacement par les voies
  connues d'OpenStreetMap. Un Moyen qui sort des chemins a pu aller ailleurs.
- **La zone théorique est un cercle.** Pour un bateau, un aéronef, ou quand le calcul d'itinéraire
  ne répond pas, la zone est un cercle : la dernière vitesse multipliée par le temps écoulé.
- **Un Moyen n'a pas de point fantôme.** Un Moyen arrêté ou dont la direction n'est pas connue
  n'en a pas.
- **La carte ne suit plus une personne de l'équipage.** Un téléphone qui se tait alors qu'il
  était avec l'équipage ne compte plus. Si la personne s'éloigne ensuite, la carte ne le montre
  pas.
- **La reprise ou l'import est refusé.** **Depuis une opération** copie 200 Moyens au plus à la
  fois, **Depuis un fichier** en importe 500 au plus. Les deux sont refusés sur une Opération
  clôturée.
