---
sidebar_position: 8
title: Administration d'instance
icon: server
description: Gérer le serveur et ses Organisations.
pastilles: [Auto-hébergement]
share_description: "Gérer une instance Faufil : ses organisations, ses comptes, les appareils sur le terrain, les retours et le serveur."
---

# Administration d'instance

L'Administration d'instance sert à exploiter l'instance elle-même : les Organisations, les
comptes, les téléphones et balises sur le terrain, les retours des utilisateurs et le serveur.

[La Vue d'ensemble de l'Administration d'instance : le menu, le bloc À traiter, quatre chiffres et les Opérations ouvertes](/img/captures/fr/coordination/instance-vue-d-ensemble.webp)

## Qui y a accès

Seul un **Gestionnaire d'instance** la voit, par l'entrée **Administration** de son menu de
compte.

:::reperes

- **Un rôle à part** Il est séparé des rôles d'Organisation et d'Opération. Un Admin
  d'Organisation n'y a pas accès, et un Agent ne peut jamais être Gestionnaire d'instance.
- **Le premier Gestionnaire** Sur une instance auto-hébergée, le compte créé au premier
  lancement. Les suivants sont nommés depuis **Utilisateurs**, dans le menu ⋯ d'un compte.
- **Lire, pas agir** Il lit les données de toutes les Organisations, mais n'agit dans une
  Opération que s'il y a un Rôle d'opération.

:::

Certaines lectures nominatives s'écrivent au **Registre d'instance**, qui ne s'efface jamais :
l'ouverture d'une fiche utilisateur, du Journal d'une Opération, des Actions, des trames brutes
d'une balise et de son journal de diagnostic. Si cette écriture échoue, la page ne s'affiche pas.

Le menu à gauche range les pages sous la Vue d'ensemble en quatre groupes : Comptes, Activité,
Accès externes et Serveur. Certaines entrées donnent un nombre, et celui de **Retours** est en
orange tant qu'un retour attend d'être trié. Sur téléphone, le menu s'ouvre par **Ouvrir le menu**.

## Vue d'ensemble

La page d'accueil se rafraîchit toutes les 30 secondes.

:::reperes

- **À traiter** Les Trackers sans position sur des Opérations ouvertes, les invitations
  d'Organisation expirées sans réponse, les retours non traités, les Organisations sans
  Opération depuis 14 jours, les comptes sans session depuis plus de 15 jours, et un serveur
  proche de ses limites. Chaque ligne donne d'abord le nombre, puis un bouton vers la page où
  agir.
- **Réémettre** Ouvre une nouvelle invitation déjà remplie. Rien n'est envoyé avant
  validation.
- **Quatre chiffres** Organisations, utilisateurs, Opérations ouvertes et Moyens à jour, avec
  le nombre actuel.
- **Opérations ouvertes** Les six dont l'activité est la plus récente, avec les mêmes colonnes que la page
  Opérations. **Toutes les Opérations** ouvre la liste complète. L'état de chaque Organisation
  se lit dans Organisations.

:::

## Comptes

### Organisations et Invitations

**Inviter une Organisation**, en haut de ces deux pages, ouvre la fenêtre d'invitation.

:::reperes

- **Organisations** Une ligne par Organisation : son logo, son nom et son tag, son état, son
  Palier, ses membres (trois photos et leur nombre), ses Opérations, l'espace qu'elle utilise
  et sa dernière activité. L'état s'écrit en toutes lettres à côté d'un point de couleur
  (« Jamais utilisée », « Moyens sans position », « En sommeil »…), et sa règle s'affiche au
  survol. La recherche porte sur le nom et le tag, les pastilles filtrent par Palier, et le tri
  **À relancer d'abord**, choisi par défaut, met en tête les Organisations en rouge. Le nom
  ouvre la fiche, comme **Ouvrir la fiche** dans le menu ⋯.
- **La fiche d'une Organisation** En haut, son logo, son Palier, son état et une ligne qui
  donne ses membres, ses Opérations et sa dernière activité. À gauche, les Opérations qu'elle
  possède, avec leurs participants et leurs Moyens à jour, puis ses membres avec leur rôle et
  leur dernière session. À droite, l'espace utilisé (fichiers et calques, participants, Moyens
  et messages, en nombres seulement), puis son tag, sa date de création et la personne qui l'a
  invitée. Elle ne permet ni de suspendre ni de supprimer une Organisation.
- **Changer de Palier** Sur la fiche : Essai, Gratuite ou Payante. Une Organisation en Essai
  clôturée affiche la date de sa suppression prévue, et la sortir de l'Essai annule cette
  suppression. Le changement s'écrit au Registre d'instance.
- **Invitations** Une invitation est un lien à usage unique qui crée une Organisation. La
  personne qui l'ouvre en devient Admin. La liste montre le destinataire, le Palier, l'état,
  la date d'expiration et l'auteur de l'invitation, avec une pastille par état. Une invitation
  utilisée montre le logo et le nom de l'Organisation créée. **Inviter une Organisation**
  demande l'e-mail, le Palier et la durée de validité (7, 14 ou 30 jours, 14 par défaut), et
  peut envoyer le lien par e-mail. **Renvoyer**, sur une invitation expirée, ouvre la même
  fenêtre déjà remplie avec l'e-mail et le Palier : rien n'est envoyé avant de valider. Le menu
  ⋯ d'une invitation en attente propose **Copier le lien** et **Révoquer**. Une invitation
  révoquée ne se réactive pas.

:::

### Utilisateurs

La liste montre tous les comptes de l'instance, avec une recherche par nom ou e-mail. Chaque ligne
donne le nombre d'Organisations du compte et sa dernière session. Une pastille signale un
Gestionnaire d'instance, un Agent ou un e-mail non vérifié.

Les filtres au-dessus de la liste donnent chacun leur nombre :

- **Gestionnaires d'instance** Les comptes qui ont ce rôle.
- **Absents depuis 15 jours** Les comptes à l'e-mail vérifié sans session depuis 15 jours. Le
  point à traiter de la Vue d'ensemble ouvre ce filtre.
- **Agents** Les comptes qu'un client MCP utilise.

La **fiche** d'un compte montre ses Organisations et ses Opérations avec son rôle dans chacune,
et ses appareils (modèle, système, version de l'app). Ouvrir une fiche s'écrit au Registre
d'instance. Aucune page ne modifie ni ne supprime un compte.

**Nommer Gestionnaire d'instance**, dans le menu ⋯ d'un compte ou en haut de sa fiche, donne le
rôle après une confirmation. **Retirer Gestionnaire d'instance** le reprend : la personne garde son
compte et ses Opérations. Le dernier Gestionnaire d'instance ne peut pas être retiré, et un Agent
ne peut pas être nommé.

## Activité

### Opérations

Toutes les Opérations de l'instance, avec une recherche par nom, un filtre par Organisation et
une pastille par statut avec son nombre. La page s'ouvre sur les Opérations ouvertes.
**Afficher plus** charge la suite.

Chaque ligne montre l'Organisation propriétaire avec son logo, trois participants et leur
nombre, et les **Moyens à jour** : ceux qui ont envoyé une position depuis moins de 2 minutes,
sur le nombre de Moyens de l'Opération. La barre est verte à partir de la moitié, orange en
dessous. Une Opération qui n'est pas ouverte affiche « sans objet ». Une Opération
d'Entraînement porte une étiquette. Le nom, ou **Ouvrir
la fiche** dans le menu ⋯, ouvre le détail d'une Opération : ses Organisations, ses membres et
ses Moyens. **Voir le Journal** ouvre son Journal complet, messages compris, quelle que soit
l'Organisation qui a écrit chaque entrée.

### Terrain

En haut, trois chiffres sur 30 jours pour l'App Terrain : les personnes qui l'ont utilisée (et
combien sur 7 jours), les Sorties en solo et les Alertes. Les Sorties et les Alertes d'Entraînement
sont comprises dans le chiffre, et leur part est écrite en dessous. Le titre des Alertes donne au
survol leur nombre par cause. À côté, **Versions de l'app** montre en barres les versions
installées, la plus répandue d'abord, avec le nombre de personnes.

**Trackers en service** liste chaque balise et téléphone affecté à un Moyen sur une Opération
ouverte, groupés par Opération. En tête de groupe : le nom de l'Opération, qui ouvre sa fiche, le
logo et le nom de l'Organisation, et le nombre de Trackers sans position. Les Opérations qui en ont
le plus viennent d'abord. Dans un groupe, chaque Tracker donne son Moyen, son état (**Sans
position**, **En retard** ou **À jour**, dans cet ordre), sa dernière position et le délai entre la
capture et la réception. Un groupe montre cinq Trackers ; **Voir les … autres** montre le reste.

Les pastilles filtrent par état et donnent leur nombre. Deux listes filtrent par Organisation et
par Opération ; filtrer sur une Opération montre tous ses Trackers. La recherche trouve un Tracker
par son nom ou son e-mail. Si elle trouve un compte qui n'a aucun Tracker en service, une ligne
donne la raison (**Observateur : pas de Moyen**, **Aucun Moyen affecté**, **Opération en
préparation**, **Opération clôturée** ou **Aucune Opération**) et ouvre sa fiche. Cette recherche
n'est pas notée au Registre d'instance. **Ouvrir le détail**, dans le menu ⋯, ou le nom du Tracker
ouvre son détail.

Le détail d'une balise montre ses trames brutes sur une période (1 h, 6 h, 24 h ou au choix), sa
trajectoire, son appareil et le journal de diagnostic remonté par le téléphone.

### Retours, Actions et Registre d'instance

:::reperes

- **Retours** Les messages envoyés depuis les deux apps, **À trier** ou **Archivés**. Le retour
  choisi dans la liste s'ouvre à droite, avec son contexte (personne, app, appareil, écran,
  Opération) et le journal de diagnostic. **Lier l'issue** y note un numéro de ticket,
  **Archiver** le range.
- **Actions** Les dernières entrées du Journal de toutes les Opérations, avec leur Opération,
  leur Organisation et leur gravité. Recherche, Type, Gravité et Période les filtrent.
  **Masquer les connexions**, coché par défaut, retire les entrées de connexion. Un badge
  Agent suit le nom d'un Agent.
- **Registre d'instance** Les actions sensibles des Gestionnaires d'instance, filtrées par
  auteur et par période. Il ne s'efface jamais.

:::

## Accès externes

:::reperes

- **Agents** Créer un Agent, lui donner une nouvelle clé, le désactiver. Voir
  [Agents](/app-coordination/agents). La liste donne pour chaque Agent qui l'a créé et quand,
  ses Organisations (logo et nom, ou leur nombre à partir de trois, la liste au survol), son
  Rôle, le nombre d'Opérations où il entre, son état et sa dernière activité. Si son Rôle n'est
  pas le même partout, la colonne dit « Selon l'Organisation » et le détail s'affiche au survol.
  Un Agent actif sans Organisation propose **Ajouter à une Organisation**.
- **Applications** Les logiciels externes qu'une personne peut autoriser à agir avec son
  compte. QGIS est déjà là. La liste donne le type de chaque application sous son nom, les
  permissions qu'elle peut demander et son état. Son identifiant se copie depuis le menu ⋯,
  **Copier l'identifiant**. **Déclarer l'application** demande son nom, son type, ses adresses de
  retour et les permissions qu'elle peut demander. Un **Logiciel installé** n'a pas de secret.
  Un **Site web** reçoit un secret, affiché une seule fois. Une adresse de retour commence par
  `https://`, ou par `http://` vers le poste lui-même (`127.0.0.1`, `[::1]` ou `localhost`).
  **Désactiver** refuse l'application dès son prochain appel, et plus personne ne peut
  l'autoriser. **Réactiver** rend les accès déjà accordés. Une application ne se modifie pas et
  ne se supprime pas. Chaque geste s'écrit au Registre d'instance.
- **Clés d'API** Une clé d'instance agit au nom de celui qui la crée, pour une seule
  permission : émettre des Invitations de provisionnement au Palier Essai. À la création,
  choisissez sa durée de validité (30, 90 ou 365 jours) et le nombre de requêtes qu'elle peut
  faire par heure (1000 par défaut). Au-delà, l'API répond `429` jusqu'à la fin de l'heure,
  comptée depuis sa première requête de cette heure.
  Une clé expirée est refusée, puis retirée de la liste ; créez-en une autre avant son
  échéance. La clé ne s'affiche qu'une fois. **Révoquer** la coupe tout de suite, et c'est
  définitif. La liste donne pour chaque clé son nom, la personne qui l'a créée et quand, ses
  premiers caractères, sa permission, sa limite par heure, sa date d'expiration, son état et
  son dernier usage.

:::

## Serveur

### Santé

Une phrase en tête dit si tout va bien. Sinon, elle nomme le premier problème : un disque, la
mémoire, le processeur ou la ligne réseau au-delà de son seuil, ou un disque plein dans moins
de 30 jours au rythme actuel. Le processeur et le réseau sont jugés sur la moyenne des 10
dernières minutes, la mémoire et le disque sur la dernière mesure. Sans mesure depuis
10 minutes, la phrase donne l'heure de la dernière.

**Maintenant** montre le processeur, la mémoire, chaque disque et le réseau tels qu'ils sont,
quelle que soit la période choisie plus bas : le pourcentage, la valeur sur le total, une barre
et le pic de la période avec son heure. Sans débit de ligne déclaré, le réseau donne son débit
seul.

**Évolution** porte le choix de la période, de 1 heure à 1 an, puis les courbes de la machine
et de **Faufil** (requêtes de l'API et erreurs, latence, connexions temps réel, taille de la
base, positions reçues, services et redémarrages), chacune avec son pic. La phrase, la barre
et la courbe d'une ressource passent en orange puis en rouge selon sa valeur actuelle. Un pic
passé ne change pas la couleur. Sans collecte configurée sur le serveur, la page le dit en une
ligne.

[La page Santé : les périodes de 1 h à 1 an, la collecte non configurée, puis les courbes de l'API et de la base](/img/captures/fr/coordination/instance-serveur.webp "La collecte n'était pas configurée sur ce serveur : la capture ne montre pas l'état de la machine.")

### Données

**Purger l'historique de position** efface, pour **toute l'instance** et toutes les
Organisations, avec le nombre de lignes de chacun :

- les relevés bruts de position ;
- la trace des Moyens sur la carte ;
- la position actuelle des Moyens.

:::danger
La purge est irréversible : rien ne permet de retrouver ces positions, et le Rejeu ne montre plus les déplacements des Opérations passées.
:::

- **Ce qui reste** Les POI, le Journal, le Registre d'instance, les affectations, les Moyens et les
  balises ne sont pas touchés.
- **Pour confirmer** **Purger…** ouvre une fenêtre qui donne le total des lignes. Il faut taper
  **PURGER**. La purge s'écrit au Registre d'instance avec le
  nombre de lignes effacées.
- **Après** Une App Coordination déjà ouverte garde ses derniers marqueurs jusqu'au
  rechargement de la page.
