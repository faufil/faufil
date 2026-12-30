---
sidebar_position: 3
title: Administration
icon: building-complex
description: Créer l'Organisation, ses membres et ses Opérations.
share_title: "Administrer une organisation"
share_description: "Gérer les personnes, les rôles et les opérations d'une organisation."
---

# Administration : préparer une opération

## Organisations

La page d'une Organisation s'ouvre sur ses **Opérations**. Si vous appartenez à plusieurs
Organisations, le haut du menu permet d'en changer. La liste des Organisations indique votre
rôle et l'activité de chacune.

:::reperes[Le menu de l'Organisation]

- **Personnes** Les comptes de l'Organisation, avec leur rôle d'organisation et le nombre
  d'Opérations de l'Organisation où chacun participe (survolez le nombre pour voir leurs noms).
  Un Admin y change le rôle d'une personne ou la retire, et **Voir** lui montre ses connexions.
  Pour inviter, voir [Inviter dans l'Organisation](/equipe/inviter#inviter-dans-lorganisation).
- **Modèles des opérations** Types de moyens, de POI et de zones, statuts des moyens, calques
  de référence.
- **Matériel** Les balises (expérimental).
- **Organisation** **Identité**, **Consommation** et **Réglages**.

:::

:::reperes[Organisation, rubrique par rubrique]

- **Identité** Nom, sigle et logo. Le sigle s'affiche tant qu'il n'y a pas de logo. Le nom et
  le sigle s'enregistrent quand vous quittez le champ ou appuyez sur Entrée, le logo dès qu'il
  est choisi.
- **Consommation** Voir [plus bas](#consommation).
- **Réglages** Trois blocs, que tous les membres voient et qu'un Admin seul change :
  - **Historique** Le délai avant que l'historique d'une Opération clôturée soit
    [anonymisé](/apres/cloture-et-donnees#conservation-et-anonymisation) : 30, 90 ou 180 jours
    (par défaut), 1 an, 2 ans, ou une autre durée de 1 à 3 650 jours.
  - **Position estimée** Sa durée dans les Opérations dont l'Organisation est propriétaire :
    de 5 à 60 minutes pour les véhicules (60 par défaut), de 5 à 300 minutes à pied (180 par
    défaut). Les bateaux et les drones suivent la durée des véhicules. Voir [la position
    estimée](/equipe/moyens-et-equipes#voir-la-position-estimée).
  - **Supprimer** La [suppression de l'Organisation](#supprimer-lorganisation).

:::

### Consommation

Réservée aux Admins de l'Organisation. La page ne montre que des nombres, jamais un nom de
personne ou de fichier.

[La page Consommation : l'espace utilisé réparti entre photos, PDF et calques, puis une ligne par opération](/img/captures/fr/coordination/consommation.webp)

- **En haut**, l'espace utilisé, réparti entre photos, PDF et calques, puis le nombre
  d'Opérations, de personnes et de Moyens.
- **En dessous**, une ligne par Opération dont l'Organisation est propriétaire, la plus lourde
  en premier : participants, Moyens, POI, Zones, messages, photos, PDF, calques et espace.
- **Une Opération partagée** compte chez son propriétaire, pas chez les Organisations invitées.
- **Ne sont pas comptés** les fichiers retirés, les Moyens, POI et Zones archivés, et le compte
  du lien public.

:::reperes[Pendant un essai]

- **50 Mo** L'espace est limité. La page indique la place restante et le nombre de photos
  qu'elle permet encore (0,5 Mo par photo).
- **À partir de 80 %** La place restante s'affiche en orange, puis en rouge quand l'espace est
  plein.
- **Espace plein** Les nouveaux fichiers et calques sont refusés. Les messages texte, les
  positions et les SOS passent toujours.

:::

Hors essai, il n'y a pas de limite.

### Supprimer l'organisation

Un Admin supprime l'Organisation depuis **Réglages**. Ses membres, ses modèles, ses
réglages et les Opérations qu'elle est seule à utiliser sont effacés. La fenêtre de
confirmation les liste et demande de recopier le nom de l'Organisation.

:::danger
La suppression est refusée tant qu'une Alerte est ouverte ou qu'une Sortie en solo est en cours sur l'un de ses Moyens.
:::

Dans une Opération partagée avec d'autres Organisations :

- **Son historique reste** : positions, affectations, messages et Journal.
- **Ses Moyens sont archivés** et s'affichent sous « Organisation supprimée ».
- **Les noms de ses membres sont retirés** de ces données, et un Moyen temporaire devient
  « Moyen temporaire ». Le texte des messages et du Journal ne change pas.
- **Si elle était propriétaire de l'Opération**, celle-ci reste sans propriétaire et ses
  paramètres passent en lecture seule.

Son sigle redevient libre pour une nouvelle Organisation.

### Nouveautés

Quand l'application change, une carte « Nouveautés » apparaît en bas du menu de
l'Organisation, avec le premier changement de la semaine. **Voir les … nouveautés** ouvre la
liste, semaine par semaine, et un lien vers les notes de version complètes. La croix ferme la
carte. Elle revient quand une nouvelle semaine apporte du nouveau, et ne s'affiche pas dans
une Opération.

L'entrée **Nouveautés** du menu de votre compte rouvre la liste à tout moment. Un point vert
sur votre avatar signale une note que vous n'avez pas encore vue. Sur une instance
auto-hébergée, la liste est celle de la version installée.

## Opérations

La page **Opérations** les classe en trois onglets : **Ouvertes**, **En préparation** et
**Clôturées**. La roue dentée d'une ligne ouvre les Paramètres de l'Opération, où se font le
renommage et la suppression.

[La page Opérations : les onglets Ouvertes, En préparation et Clôturées, une ligne par opération avec sa roue dentée](/img/captures/fr/coordination/liste-des-operations.webp)

1. **Créez une Opération** avec **Créer une opération**.
2. **Définissez sa période**, et rattachez-la à l'Organisation.

Utilisez une **opération d'entraînement** pour tester sans conséquence.

## Moyens et équipes

Créer les Moyens et les Équipes, puis y affecter les personnes : voir
[Moyens et équipes](/equipe/moyens-et-equipes). Le parc de balises de l'Organisation est décrit
dans [Balises Meshtastic](/app-coordination/balises).

## Catalogues d'organisation (modèles)

Une Organisation entretient des **modèles**, copiés dans chaque nouvelle Opération. Chaque
catalogue a sa page sous **Modèles des opérations**, dans le menu de l'Organisation. En tête de
chaque page, un bandeau le rappelle, avec un lien vers les Opérations ouvertes.

:::reperes

- **Statuts des moyens** Voir [Statuts et pause](/equipe/statuts-et-pause#activer).
- **Types de moyens, de POI, de zones** Une liste par catalogue, que l'on réordonne par la
  poignée. Le menu **⋯** d'une ligne propose **Modifier** et **Supprimer**. Les réglages propres
  aux Types de POI et de zones sont dans [POI](/carte/poi#activer) et
  [Zones](/carte/zones#activer).
- **Ajouter depuis une activité** À côté de **Créer un type**, sur les trois pages de types :
  choisissez une activité, puis cochez ses types de POI, de zones et de moyens. Ils s'ajoutent en
  fin de liste. Un type dont le nom est déjà dans la liste est grisé. Les Opérations déjà créées
  ne changent pas.

:::

L'icône d'un type de moyen ou de POI se choisit parmi des icônes rangées par thème (Secours,
Véhicules, Nautique, Aérien…). Le champ en haut cherche par nom ou par synonyme : « bouée »,
« 4x4 », « zodiac » ou « poids lourd » suffisent, avec ou sans accents. Le nom d'une icône
s'affiche au survol. Au clavier, les flèches passent d'une icône à l'autre, Entrée choisit,
Échap ferme.

À la création d'une Opération, ces modèles y sont **copiés**. Les modifier après coup ne touche
pas les Opérations déjà créées. Deux copies se font ensuite à la demande, sans lien entre la
copie et l'original :

:::reperes

- **Reprendre un modèle** En tête de chaque page de types d'une Opération : cochez les modèles
  créés après elle, ils s'ajoutent en fin de liste. Un modèle dont le nom existe déjà dans
  l'Opération est marqué « déjà présent ».
- **Enregistrer comme modèle** Dans le menu **⋯** d'un type de l'Opération : le type devient un
  nouveau modèle de l'Organisation. Réservé à l'**Admin** de l'Organisation.

:::

## Calques de référence

Voir [Calques et imports](/carte/calques#activer).

## Les Paramètres d'une opération

L'onglet **Paramètres** s'ouvre sur la **Vue d'ensemble**. Le bloc **À régler** liste ce qui
manque encore : aucun Moyen, aucun participant invité, pas de périmètre, SOS désactivé, aucun
Responsable d'alerte, un seul Admin. Chaque ligne a un bouton vers la rubrique où le régler, et
disparaît une fois le point réglé. Un Agent ne compte pas comme deuxième Admin. Quand tout est
réglé, le bloc disparaît. Il n'apparaît pas sur une Opération clôturée, ni pour un Membre ou un
Observateur.

Les cartes placées dessous résument chaque rubrique et l'ouvrent d'un clic. La carte Zone et
itinéraires donne la taille du périmètre. Les rubriques du menu et les cartes sont des liens : un
clic du milieu ouvre la rubrique dans un nouvel onglet.

[La Vue d'ensemble des Paramètres : le menu des rubriques à gauche, le bloc À régler et une carte par rubrique](/img/captures/fr/coordination/parametres.webp)

:::reperes[Le menu des rubriques, par groupe]

- **Opération** Général, Zone et itinéraires.
- **Personnes** Participants, Moyens et équipes.
- **Terrain** Autorisations, SOS et solo.
- **Types** Types de moyens, Types de POI, Types de zones.
- **Exercice** Faux moyens, sur une opération d'entraînement.

:::

:::reperes[Ce que règle chaque rubrique]

- **Général** Le nom, enregistré quand vous quittez le champ, le type (fixé à la création) et
  l'**avancement** en trois étapes (Préparation, Ouverte, Clôturée). Le bouton sous les étapes passe à la suivante après
  confirmation, et rouvre une Opération clôturée. La suppression est en bas de page.
- **Zone et itinéraires** Le Périmètre, la zone couverte qui prépare la carte hors ligne (voir
  [Hors ligne](/carte/hors-ligne)), et la distance gardée des POI dangereux, **Contourner les POI dangereux** (voir
  [POI](/carte/poi#activer)).
- **Autorisations** Un interrupteur par action que le terrain peut faire sans passer par la
  coordination : changer de moyen, répondre aux messages, créer des POI, choisir son POI,
  réordonner sa tournée, passer seul au POI suivant. Le **?** de chaque ligne dit ce que l'action
  permet. Un changement s'enregistre aussitôt, et **Enregistré** s'affiche à côté. Un aperçu
  montre ce que l'équipage voit dans l'App Terrain.
- **SOS et solo** Voir [plus bas](#sos-sortie-en-solo-et-responsables-dalerte).
- **Types de moyens, de POI, de zones** Une liste par catalogue, que l'on réordonne par la
  poignée. Un type de POI se modifie dans le panneau à droite de la liste. Les autres se
  modifient depuis le menu **⋯** de leur ligne.
- **Faux moyens** Sur une opération d'entraînement, crée des Moyens qui ont chacun un faux
  traceur, dispersés dans un cercle. Le centre se place sur la carte, d'un clic ou en déplaçant
  l'épingle. Il part du milieu du Périmètre, ou des POI s'il n'y a pas de Périmètre. Ces Moyens
  bougent sur la carte quand le programme `fake:positions` de l'API tourne sur le serveur.

:::

Sur un téléphone, les Paramètres s'ouvrent sur la liste des rubriques, sous le bloc **À régler**.
Une rubrique s'ouvre en plein écran, et la flèche en haut ramène à la liste. Les trois catalogues
partagent la ligne **Types** : des boutons en haut de la page passent de l'un à l'autre. Les
tableaux deviennent des listes, avec le nom, une ligne de détail et le menu **⋯** de chaque
élément. Pour réordonner un type, ce menu propose **Monter** et **Descendre**. Le Périmètre se
déplace et se redimensionne au doigt, ou se saisit par **Coordonnées**.

Les calques et les imports se gèrent dans l'onglet **Calques**, et les lots importés sont dans
l'onglet **Points d'intérêt**.

## Faire venir des participants

QR code, e-mail ou ajout direct : voir [Inviter](/equipe/inviter). Ce que chaque rôle permet :
voir [Rôles](/concepts/roles-visibilite).

## Agents

Un **Agent** est un compte qui n'est pas une personne : un client MCP s'y connecte avec une clé
pour lire et agir dans Faufil, avec les rôles qu'on lui donne. Sa création, sa clé et son entrée
dans une Organisation sont dans [Agents](/app-coordination/agents).

## SOS, Sortie en solo et Responsables d'alerte

Dans **Paramètres › SOS et solo**, un Admin règle le bouton SOS, la Sortie en solo et le seuil
de batterie faible. Un Admin ou un Éditeur choisit les Responsables d'alerte. Le détail est
sur les pages [SOS](/securite/sos), [Partir en solo](/securite/partir-en-solo) et
[Alertes et responsables](/securite/alertes).
