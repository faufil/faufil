---
title: Journal et export
sidebar_position: 1
icon: notebook-text
description: Relire ce qui s'est passé et l'exporter.
share_description: "Lire le journal d'une opération, y ajouter une entrée et l'exporter."
gestes: true
hide_table_of_contents: true
---

# Journal et export

## À quoi ça sert

Le Journal est la main courante de l'Opération. Aucune entrée n'est jamais modifiée ni supprimée.
C'est la trace de référence pour le débriefing, et l'export en fait un document à classer ou à
transmettre.

:::cartes

- **Manuelle** Une entrée écrite par un Admin ou un Éditeur de l'Opération.
- **Automatique** Une entrée écrite par Faufil à chaque événement, d'une connexion à une Alerte.

:::

## Activer

Le Journal n'a rien à activer. Tous les participants de l'Opération le lisent, selon la
visibilité de chaque entrée. Écrire une entrée et exporter sont réservés à l'Admin et à
l'Éditeur de l'Opération.

## Côté coordination

::groupe[Relire]

### :icone[notebook-text] Lire le Journal {#lire-le-journal}

L'onglet **Journal** liste les entrées, les plus récentes en haut, regroupées par jour.

1. Ouvrez l'onglet **Journal** du menu de l'Opération.
2. Survolez une ligne, ou cliquez dessus, pour lire l'entrée entière.

[L'onglet Journal : les entrées du mercredi 23 décembre, avec leur heure et leur niveau, à côté de la carte](/img/captures/fr/coordination/journal.webp)

**Exemple.** « 4x4 Die a vu Citerne de Sallières. », à 13:53:56, porte la roue dentée des
entrées automatiques.

:::details

Chaque ligne porte un point à la couleur du niveau, l'heure, puis le début du texte. Une entrée
manuelle ou un message commence par la photo et le nom en gras de son auteur, les autres entrées
automatiques par une roue dentée. Les nouvelles entrées arrivent sans recharger la page, à leur
heure : un message écrit sans réseau à 14:02 et reçu à 17:31 se range parmi les entrées de 14:02.

L'entrée entière donne l'auteur, la date et l'heure, la nature, le texte, la visibilité, le niveau
et la cible. Une entrée a l'une de ces visibilités :

- **Protégé** : seuls les participants de l'Organisation de son auteur la voient.
- **Opération** : tous les participants la voient.

#### Les niveaux {#les-niveaux}

| Niveau | Couleur |
| --- | --- |
| **Faible** | bleu |
| **Mineur** | vert |
| **Majeur** | jaune |
| **Critique** | orange |
| **Sévère** | rouge |

Une ligne **Critique** ou **Sévère** porte en plus un bord coloré, et une icône d'alerte dans son
détail. Seule une entrée manuelle peut n'avoir aucun niveau : son point est gris.

Une entrée automatique reçoit toujours un niveau. Un SOS est **Sévère**, un Check-in manqué ou un
Signal perdu est **Critique**, comme une Alerte que personne n'a prise en charge au bout de 10
minutes. Une batterie faible est **Majeur**, comme un message **Urgent** de la coordination.

#### Ce qui s'écrit tout seul {#ce-qui-sécrit-tout-seul}

- **Connexions** : l'ouverture d'une session sur l'App Coordination ou l'App Terrain.
- **Opération** : un changement d'avancement (démarrage, clôture, réouverture), un changement de
  réglages (nom, Périmètre, Autorisations, SOS et solo), le choix des Responsables d'alerte. Une
  modification de réglages fait une seule entrée, avec l'Admin qui en est l'auteur.
- **Participants** : une Invitation envoyée ou acceptée, un lien de participation créé, révoqué
  ou utilisé, un lien public créé, renouvelé ou révoqué.
- **Moyens** : création, modification, suppression, changement de statut ou d'Équipe, et chaque
  affectation, y compris un changement de Moyen fait depuis le terrain.
- **Équipes, balises et types** : une Équipe créée, renommée ou supprimée, une balise ajoutée ou
  retirée, un type de Moyen, de POI ou de Zone créé, modifié ou supprimé.
- **Carte** : un POI créé, modifié ou supprimé, une Zone créée, levée ou supprimée, un import
  ou un calque ajouté, déplacé ou supprimé.
- **Pilotage** : l'envoi d'un Moyen vers un POI, sa prise de connaissance, l'arrivée, le retrait,
  et chaque mise à jour d'une tournée.
- **Messages** : chaque message, et le retrait d'une photo ou d'un PDF (« Image retirée »,
  « Document retiré », sans le nom du fichier).
- **Sécurité** : une Alerte ouverte, prise en charge ou close, et les étapes d'une Sortie en solo.
- **Exports** : chaque export du Journal, voir [Exporter le Journal](#exporter), et chaque export
  des données, voir [Exporter les données de l'Opération](#exporter-les-donnees).

:::

### :icone[list-filter] Chercher et filtrer {#chercher-et-filtrer}

Le champ **Rechercher…** trouve un mot dans le texte ou la cible, sans tenir compte des
majuscules.

1. Tapez un mot dans **Rechercher…**.
2. Cliquez sur **Filtrer**, puis cochez un niveau, une nature, une cible ou une période.
3. **Réinitialiser** efface les filtres et la recherche.

[Le menu Filtrer du Journal : les sections Niveau, Nature et Cible](/img/captures/fr/coordination/filtrer-le-journal.webp)

**Exemple.** **Critique** et **Sévère** cochés ne gardent que les entrées les plus graves, comme
un SOS ou un Check-in manqué.

:::details

Le bouton **Filtrer** ouvre quatre sections :

- **Niveau** : les cinq niveaux, et **Sans niveau** ;
- **Nature** : **Manuelle** ou **Automatique** ;
- **Cible** : **Moyen**, **POI**, **Zone**, **Affectation POI**, **Message**, **Invitation**,
  **Lien de participation**, **Lien public**, **Import**, **Calque**, **Source**, **Équipe**,
  **Balise**, **Type de POI**, **Type de Zone**, **Type de Moyen**, et **Sans cible** ;
- **Période** : **De** et **À**, avec une date et une heure.

Les cases cochées d'une même section s'additionnent ; les sections se combinent entre elles. Le
bouton affiche le nombre de sections actives.

:::

::groupe[Écrire et exporter]

### :icone[pencil] Écrire une entrée {#écrire-une-entrée}

Une entrée manuelle note ce que Faufil ne voit pas : une décision, un appel, un constat.

1. Écrivez dans le champ **Écrire une entrée…**.
2. Choisissez la visibilité : **Protégé** (par défaut) ou **Opération**.
3. Choisissez au besoin un **Niveau** : **Aucun** par défaut, ou de 1 (Faible) à 5 (Sévère).
4. Appuyez sur **Entrée** ou cliquez sur **Envoyer**.

[Une entrée en cours d'écriture sous la liste : Protégé est choisi, et le niveau 2](/img/captures/fr/coordination/ecrire-au-journal.webp)

**Exemple.** « Feu de branches éteint au bois de Laval », **Protégé**, niveau 2 (Mineur).

:::details

L'heure de l'entrée est celle de son enregistrement. Une entrée manuelle ne porte ni pièce
jointe ni cible, et compte 10 000 caractères au plus. Votre nom reste attaché à l'entrée, même
après l'anonymisation de l'Opération.

:::

### :icone[download] Exporter le Journal {#exporter}

Le bouton **Exporter** propose **CSV**, **XLSX (Excel)** et **PDF**.

1. Cherchez et filtrez au besoin : l'export reprend la recherche et les filtres du moment.
2. Cliquez sur **Exporter**.
3. Choisissez le format. Le fichier est fabriqué dans votre navigateur.

[Une entrée est écrite dans le Journal, une recherche est faite, puis l'export est ouvert](/videos/app-coordination/journal.mp4 "20 secondes, sans son.")

**Exemple.** Le **PDF** « Main courante » de toute l'Opération, à joindre au rapport.

:::details

L'export contient toutes les entrées qui répondent à la recherche et aux filtres, sans limite.

- Le **PDF**, intitulé « Main courante », est le document qu'on classe et qu'on transmet. Son
  en-tête donne l'Opération, les Organisations participantes, la période, l'auteur de l'export,
  la date d'édition et les filtres appliqués. Il rappelle que le Journal est immuable, et ses
  pages sont numérotées.
- Le **XLSX** a deux feuilles : **Main courante** pour les entrées, à trier et compter, et
  **Export** avec le même en-tête que le PDF.
- Le **CSV** ne contient que les entrées : heure en UTC, nature, chiffre du niveau. Le filtre
  n'apparaît que dans le nom du fichier.

Les colonnes sont **Horodatage**, **Reçu à**, **Type**, **Gravité**, **Auteur**, **Cible** et
**Texte**. **Reçu à** n'est rempli que pour une entrée arrivée en retard, comme un message écrit
sans réseau. Le fichier s'appelle `main-courante-<opération>-<date>`, suivi de `-filtre` quand
une recherche ou un filtre est actif.

Chaque export s'écrit au Journal, au niveau **Faible** et visible de toute l'Opération, avec son
format, son nombre d'entrées et ses filtres. L'entrée est écrite même si la fabrication du
fichier échoue ensuite : « L'export a échoué. Réessayez. »

:::

### :icone[archive] Exporter les données de l'Opération {#exporter-les-donnees}

Le Journal ne contient pas les positions ni la carte. Le zip des données les reprend.

1. Ouvrez **Paramètres › Général**, carte **Données**, et cliquez sur **Exporter…**.
2. Cochez les données voulues. Toutes sont cochées à l'ouverture.
3. Cochez au besoin **Inclure les noms des personnes**.
4. Cliquez sur **Exporter** : le navigateur télécharge le zip.

[La fenêtre Exporter les données : six données cochées, Inclure les noms des personnes décochée](/img/captures/fr/coordination/exporter-l-operation.webp)

**Exemple.** Les **Traces des Moyens** en GPX, à ouvrir dans un logiciel de cartographie.

:::details

Le bouton est là pour l'Admin et l'Éditeur de l'Opération, même clôturée.

| Donnée | Fichiers du zip |
| --- | --- |
| **Traces des Moyens** | un fichier GPX par Moyen suivi dans `traces/`, et `traces.geojson` |
| **POI** | `poi.kml` et `poi.geojson` |
| **Zones** | `zones.kml` et `zones.geojson` |
| **Positions** | `positions.csv` : Moyen, heure, latitude, longitude, cap, vitesse |
| **Affectations** | `affectations.csv` : personne, Moyen, début, fin |
| **Dépêches** | `depeches.csv` |

Le zip contient aussi `LISEZMOI.txt`, qui donne la date de l'export, les données choisies et,
avec les noms, son auteur. Les traces sont complètes, sans lissage. Les heures sont en UTC, les
coordonnées en WGS 84.

La case **Inclure les noms des personnes** est décochée à chaque ouverture. Sans elle, chaque
personne devient « Personne 1 », « Personne 2 », la même dans tous les fichiers, et un Moyen
temporaire devient « Moyen temporaire 1 ». Un nom tapé à la main dans un POI ou dans le nom d'un
Moyen reste tel quel. Une Opération anonymisée donne « Anonymisé », même avec la case cochée.

Le zip est nommé `<opération>-<date>.zip`, et la fenêtre se ferme. Chaque export s'écrit au
Journal, au niveau **Faible**, avec les données choisies et la case des noms.

Les messages, les statuts et le Journal ne sont pas dans le zip : ils se trouvent dans l'export du
Journal, voir [Exporter le Journal](#exporter). Les calques non plus : chacun s'exporte depuis
l'onglet **Calques**.

:::

### :icone[smartphone] Lire le Journal sur un téléphone {#sur-un-téléphone}

Sous 768 pixels de large, le Journal prend tout l'écran.

1. Touchez une entrée pour lire son auteur, sa date, sa visibilité et sa cible.
2. Touchez **Voir sur la carte** quand la cible est un Moyen placé, un POI ou une Zone.
3. Écrivez en bas, dans le champ **Écrire une entrée…**, puis touchez le bouton d'envoi.

[Le Journal sur un téléphone : les entrées du jour, puis le niveau, la visibilité et le champ d'écriture en bas](/img/captures/fr/coordination/journal-sur-telephone.webp)

**Exemple.** Vous touchez « Équipe 2 arrivée au col », puis **Voir sur la carte** : **Pilotage**
s'ouvre, la carte centrée sur l'Équipe 2.

:::details

En haut, la loupe ouvre **Rechercher…**, puis viennent **Filtrer** et **Exporter**. Le filtre et
l'export s'ouvrent en plein écran. Une nouvelle entrée s'ajoute en haut sans déplacer ce que vous
lisez plus bas.

:::

## Côté terrain

L'App Terrain n'affiche pas le Journal. Ce que vous y faites s'y écrit pourtant : connexion,
changement de statut ou de Moyen, SOS, Sortie en solo, arrivée, messages et POI.

Le téléphone y note aussi des événements techniques, avec la position GPS et la batterie : début
et arrêt d'un déplacement, perte et retour du réseau.

## Sans réseau

- **Une action faite sans réseau n'arrive au Journal qu'à son envoi.** Une entrée automatique est
  écrite quand l'action arrive au serveur, par exemple un message ou un POI créé sur le terrain.
- **Les événements techniques du téléphone ne sont pas rattrapés.** Sans réseau, ils sont perdus.
- **Côté coordination, il n'y a pas de file d'attente.** Le champ se vide dès l'envoi : si
  l'entrée n'arrive pas au serveur, son texte est perdu et un message d'erreur s'affiche.

## Limites et problèmes fréquents

- **Une entrée sans auteur manque au panneau.** C'est le cas de la clôture automatique d'une
  Opération d'essai, et des entrées automatiques après l'anonymisation. Elles figurent dans
  l'export, avec l'auteur « Anonymisé ».
- **Le panneau s'arrête aux 200 entrées les plus récentes.** Parmi celles qui répondent au
  filtre. Filtrez par période pour remonter plus loin, ou exportez : l'export n'a pas de limite.
- **Pas de filtre par auteur ni par Moyen précis.** Le filtre **Cible** ne trie que par sorte de
  cible ; la recherche trouve le nom d'un Moyen dans le texte.
- **Une entrée ne se corrige pas.** Écrivez-en une nouvelle qui la rectifie.
- **« Deux exports sont déjà en cours. »** Le serveur fabrique deux zip à la fois au plus.
  Réessayez quand l'un d'eux est terminé.
- **Un Membre ou un Observateur lit le Journal sans pouvoir écrire ni exporter.** Le lien public
  d'une Opération d'entraînement montre aussi l'onglet **Journal**, en lecture seule.
- **L'anonymisation garde toutes les entrées.** Elle retire seulement l'auteur des entrées
  automatiques, voir [Clôture et données](/apres/cloture-et-donnees#conservation-et-anonymisation).
