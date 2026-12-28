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

[La Vue d'ensemble de l'Administration d'instance : les onglets, le bloc À traiter, quatre chiffres et l'Adoption par Organisation](/img/captures/fr/coordination/instance-vue-d-ensemble.webp)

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

Huit rubriques : Vue d'ensemble, Organisations, Opérations, Utilisateurs, Terrain, Journal,
Accès externes et Serveur.

## Vue d'ensemble

La page d'accueil se rafraîchit toutes les 30 secondes.

:::reperes

- **À traiter** Les Trackers sans position sur des Opérations ouvertes, les invitations
  d'Organisation expirées sans réponse, les retours non traités, les Organisations sans
  Opération depuis 14 jours, les comptes sans session depuis plus de 15 jours, et un serveur
  proche de ses limites. Chaque ligne a un bouton vers la page où agir.
- **Réémettre** Ouvre une nouvelle invitation déjà remplie. Rien n'est envoyé avant
  validation.
- **Quatre chiffres** Avec leur courbe sur 30 jours : Organisations, utilisateurs, Opérations
  ouvertes et Moyens à jour.
- **Adoption par Organisation** Les six Organisations les plus à risque. **Toutes les
  Organisations** ouvre la liste complète.

:::

## Organisations

**Inviter une Organisation**, en haut de la rubrique, ouvre la fenêtre d'invitation.

:::reperes

- **Organisations** Une ligne par Organisation : son nom et son tag, son Palier, ses membres,
  ses Opérations, l'espace qu'elle utilise et sa dernière activité. La pastille de couleur
  donne son état (« Jamais utilisée depuis la création », « En sommeil »…). La recherche porte
  sur le nom et le tag, les pastilles filtrent par Palier, et le tri par risque met en tête les
  Organisations en rouge. Le nom ouvre la fiche, comme **Ouvrir la fiche** dans le menu ⋯.
- **La fiche d'une Organisation** Son tag, sa date de création et la personne qui l'a
  invitée, ses membres avec leur rôle et leur dernière session, les Opérations qu'elle possède
  et l'espace utilisé : fichiers et calques, participants, Moyens et messages, en nombres
  seulement. Elle ne permet ni de suspendre ni de supprimer une Organisation.
- **Changer de Palier** Sur la fiche : Essai, Gratuite ou Payante. Une Organisation en Essai
  clôturée affiche la date de sa suppression prévue, et la sortir de l'Essai annule cette
  suppression. Le changement s'écrit au Registre d'instance.
- **Invitations** Une invitation est un lien à usage unique qui crée une Organisation. La
  personne qui l'ouvre en devient Admin. La liste montre le destinataire, le Palier, l'état,
  la date d'expiration et l'auteur de l'invitation, avec une pastille par état. **Inviter une
  Organisation** demande l'e-mail, le Palier et la durée de validité (7, 14 ou 30 jours, 14 par
  défaut), et peut envoyer le lien par e-mail. Le menu ⋯ d'une invitation en attente propose
  **Copier le lien** et **Révoquer**. Une invitation révoquée ne se réactive pas.

:::

## Opérations

Toutes les Opérations de l'instance, avec une recherche par nom, un filtre par Organisation et
une pastille par statut avec son nombre. **Afficher plus** charge la suite. Le nom, ou **Ouvrir
la fiche** dans le menu ⋯, ouvre le détail d'une Opération : ses Organisations, ses membres et
ses Moyens. **Voir le Journal** ouvre son Journal complet, messages compris, quelle que soit
l'Organisation qui a écrit chaque entrée.

## Utilisateurs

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

## Terrain

En haut, quatre chiffres sur 30 jours pour l'App Terrain : les personnes qui l'ont utilisée (et
combien sur 7 jours), les Sorties en solo, les Alertes, et les versions installées, la plus
répandue d'abord. Les Sorties et les Alertes d'Entraînement sont comprises dans le chiffre, et leur
part est écrite en dessous. Le titre des Alertes donne au survol leur nombre par cause.

**Trackers en service** liste chaque balise et téléphone affecté sur une Opération ouverte, ceux
sans position d'abord, avec son état (**À jour**, **En retard** ou **Sans position**), son Moyen,
son Opération, sa dernière position et le délai entre la capture et la réception. Les pastilles
filtrent par état et donnent leur nombre. Deux listes filtrent par Organisation et par Opération.
**Ouvrir le détail**, dans le menu ⋯, ou le nom du Tracker ouvre son détail.

Le détail d'une balise montre ses trames brutes sur une période (1 h, 6 h, 24 h ou au choix), sa
trajectoire, son appareil et le journal de diagnostic remonté par le téléphone.

## Journal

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
  [Agents](/app-coordination/agents).
- **Applications** Les logiciels externes qu'une personne peut autoriser à agir avec son
  compte. QGIS est déjà là. **Déclarer l'application** demande son nom, son type, ses adresses de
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
  définitif.

:::

## Serveur

### Santé

Une phrase en tête dit si tout va bien. Sinon, elle nomme le premier problème : un disque, la
mémoire, le processeur ou la ligne réseau au-delà de son seuil, ou un disque plein dans moins
de 30 jours au rythme actuel. La période va de 1 heure à 1 an.

**Machine** montre le processeur, la mémoire, le disque et le réseau, chacun avec sa valeur et
sa courbe. Une courbe passe en orange puis en rouge au-delà des seuils. **Faufil** montre les
requêtes de l'API et ses erreurs, la latence, les connexions temps réel, la taille de la base
et les positions reçues, puis les services et leurs redémarrages. Sans collecte configurée sur
le serveur, la page le dit en une ligne.

[L'onglet Serveur : les périodes de 1 h à 1 an, la collecte non configurée, puis les courbes de l'API et de la base](/img/captures/fr/coordination/instance-serveur.webp "La collecte n'était pas configurée sur ce serveur : la capture ne montre pas l'état de la machine.")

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
