---
sidebar_position: 8
title: Sécurité
icon: shield
description: "Protéger le serveur et les données."
share_title: "Sécurité de l'instance"
share_description: "Protéger le serveur d'une instance Faufil et ses données : ce qui est déjà fait, ce qui reste à faire, et le RGPD."
pastilles: [Auto-hébergement]
---

# Sécurité

En auto-hébergé, **c'est vous qui êtes responsable** de l'instance et des données
qu'elle contient : des positions de personnes. Cette page dit ce que le paquet
d'installation fait pour vous, et ce qui reste à votre charge.

## Ce qui est déjà fait

- **HTTPS partout** : Caddy est le seul service joignable depuis Internet, sur les
  ports 80 (redirection) et 443.
- **Base, MQTT, API, node-exporter** ne publient aucun port : ils ne sont joignables
  que depuis le réseau interne de Docker.
- **Secrets générés** à l'installation : clé de session, mots de passe de la base et
  de MQTT. Aucun mot de passe par défaut.
- **MQTT authentifié** : le bus des positions refuse les connexions anonymes.
- **Pas d'inscription publique** : chaque compte naît d'une invitation.
- **Limitation des tentatives** de connexion et de réinitialisation de mot de passe.
- **Appels sortants protégés** : quand un calque est importé depuis une adresse (fichier
  GeoJSON, WFS, ArcGIS, Overpass, VRT), le serveur n'accepte que des adresses `http` ou
  `https` publiques. Après la résolution DNS, et à chaque redirection, il refuse les
  adresses privées, locales, link-local et celles du serveur lui-même (dont
  `169.254.169.254`, le point d'accès des métadonnées des hébergeurs). La taille
  téléchargée (200 Mo) et la durée (2 minutes) sont plafonnées. Conséquence : une source
  qui n'existe que sur votre réseau interne ne s'importe pas par son adresse. Téléversez
  le fichier à la place.

## Ce qui reste à votre charge

- **Mettre à jour** Faufil, le système et Docker. Voir
  [Mettre à jour](/auto-hebergement/mise-a-jour).
- **Pare-feu** : n'ouvrez que 22 (SSH), 80 et 443. Exemple avec `ufw` :

  ```bash
  sudo ufw allow 22/tcp && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp
  sudo ufw enable
  ```

  Attention : Docker contourne `ufw` pour les ports qu'il publie. C'est une raison de
  plus pour ne jamais ajouter de `ports:` aux services internes.
- **SSH** : connexion par clé, mot de passe désactivé.
- **Chiffrement du disque** : à activer au niveau du serveur ou de l'hébergeur si
  votre analyse de risque le demande. Faufil ne chiffre pas la base lui-même.
- **Sauvegardes hors du serveur**, testées. Voir
  [Sauvegardes](/auto-hebergement/sauvegardes).

## Vos obligations RGPD

Votre organisation est **responsable de traitement** des données de votre instance :
le projet Faufil ne reçoit ni ne voit rien. Le suivi de position en continu demande en
général une analyse d'impact (AIPD) : c'est à vous de la mener, pour votre contexte.

Chaque personne peut supprimer son compte et télécharger ses données elle-même, avec
« Télécharger mes données » dans l'App Coordination comme dans l'App Terrain.

## Sans sortie Internet

Sur un réseau fermé, Let's Encrypt ne peut pas délivrer de certificat. Utilisez une
autorité de certification interne : voir
[Utiliser un certificat interne](#utiliser-un-certificat-interne) ci-dessous.

L'App Terrain a aussi un profil « Boîtier local », en HTTP sur le réseau local. Il ne
fonctionne pas encore avec cette installation, voir
[Connecter les applications](/auto-hebergement/applications#un-serveur-sur-le-réseau-local).

Pour une box qui doit aussi afficher des cartes sans Internet, voir
[Options › Fond de carte servi par l'instance](/auto-hebergement/options#fond-de-carte-servi-par-linstance).

### Utiliser un certificat interne

1. Créez une autorité de certification interne, par exemple avec `mkcert`, et installez
   son certificat racine sur chaque poste et chaque téléphone.
2. Faites-lui signer un certificat qui couvre les deux noms de l'instance
   (`app.<domaine>` et `api.<domaine>`, ou `FAUFIL_APP_HOST` et `FAUFIL_API_HOST`) :

   ```bash
   mkcert -cert-file deploy/certs/cert.pem -key-file deploy/certs/key.pem \
     app.mon-asso.local api.mon-asso.local
   ```

3. Dans `deploy/.env`, donnez le nom des deux fichiers, sans chemin :

   ```bash
   FAUFIL_TLS_CERT=cert.pem
   FAUFIL_TLS_KEY=key.pem
   ```

4. Appliquez avec `./deploy/faufil start`.
5. Vérifiez depuis un poste où le certificat racine est installé :
   `curl https://api.mon-asso.local/health` doit répondre sans erreur de certificat.

Ne modifiez pas `deploy/Caddyfile` : `git pull` refuserait la mise à jour suivante. Le
dossier `deploy/certs/` n'est pas suivi par git. Pour renouveler le certificat,
remplacez les deux fichiers et relancez `./deploy/faufil start`. Sans `FAUFIL_TLS_CERT`,
Caddy reprend Let's Encrypt.

Avant de redémarrer le proxy, `start` et `update` font relire la configuration à
Caddy. Si un fichier manque ou si le `Caddyfile` est invalide, la commande s'arrête sur
« Caddy refuse deploy/Caddyfile ou le certificat », avec le message de Caddy, et le
proxy en service continue de tourner.
