---
sidebar_position: 4
title: Connecter les applications
icon: smartphone
description: "Relier l'App Coordination et l'App Terrain à votre serveur."
pastilles: [Auto-hébergement]
---

# Connecter les applications

## App Coordination

Rien à installer : c'est une application web. Chaque personne ouvre
`https://app.votre-domaine` dans un navigateur récent (Chrome, Edge, Firefox,
Safari). La connexion par câble aux balises Meshtastic demande Chrome ou Edge.

Pour faire venir des personnes, invitez-les depuis l'App Coordination : voir
[Administration › Faire venir des participants](/app-coordination/administration).

## App Terrain

Il n'y a pas d'app à construire : votre équipe utilise la même App Terrain que l'instance du
projet. Elle est en version de test, sur Google Play (en Europe) et sur TestFlight. Chaque
personne la règle une fois sur votre serveur, avant de se connecter :

1. Installer Faufil Terrain depuis
   [field.faufil.org/install](https://field.faufil.org/install).
2. Sur l'écran de connexion, toucher **Utiliser un autre serveur**.
3. Choisir **Mon serveur** et saisir `api.votre-domaine`. L'app ajoute `https://`.
4. Toucher **Utiliser ce serveur**. L'app vérifie que l'adresse répond comme un
   serveur Faufil, puis revient à l'écran de connexion.
5. Se connecter avec le compte reçu par invitation.

L'app garde ce choix. Il se change depuis le même lien, après déconnexion.

### Les liens et QR codes d'Opération

Le QR code d'une opération porte l'adresse de votre serveur. Un téléphone qui le
scanne demande s'il doit passer sur ce serveur, puis ouvre l'écran pour rejoindre
l'opération : un scan suffit, sans saisir l'adresse. L'App Terrain refuse de changer
de serveur pendant un suivi ou une sortie en solo.

### Un serveur sur le réseau local

L'App Terrain a un profil **Boîtier local**, pour un serveur sans nom de domaine joint
en `http://` par son adresse IP sur place (une box dans un véhicule, par exemple). Il
ne fonctionne pas encore avec cette installation : Caddy redirige `http://` vers
HTTPS, et l'API refuse les requêtes envoyées par ce profil. Sans Internet, utilisez un
certificat interne : voir
[Sécurité › Sans sortie Internet](/auto-hebergement/securite#sans-sortie-internet).

### Notifications

Pas de notification poussée sur une instance auto-hébergée, ni sur Android ni sur
iPhone. L'app reçoit les nouvelles quand elle est ouverte, et rattrape le reste quand on
y revient. Le suivi de position en arrière-plan fonctionne sur les deux.
