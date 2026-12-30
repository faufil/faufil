---
sidebar_position: 2
title: Prérequis
icon: info
description: "Le serveur, le nom de domaine et l'envoi d'e-mails à prévoir."
pastilles: [Auto-hébergement]
---

# Prérequis

Rassemblez ces trois éléments avant de commencer.

## 1. Un serveur

- **Linux** 64 bits (Debian 12 ou Ubuntu 24.04 conseillés), avec un accès `root` ou
  `sudo`.
- **Docker** et le plugin **Docker Compose** v2. Sur Debian ou Ubuntu, la méthode
  officielle est décrite sur [docs.docker.com/engine/install](https://docs.docker.com/engine/install/).
  Vérifiez :

  ```bash
  docker --version
  docker compose version
  ```

- **git** (`apt install git`).
- **Taille** : 2 cœurs, 4 Go de mémoire et 40 Go de disque suffisent pour démarrer.
  Sur une machine de cette taille, la première construction des images prend environ
  4 minutes. Une instance neuve au repos utilise environ 0,5 Go de mémoire, et ses
  images environ 9 Go de disque. La place prise par les positions dépend du nombre de
  personnes suivies et de la durée de vos Opérations : la page Santé de
  l'administration montre la tendance une fois l'instance en service.

### GDAL et l'espace des calques liés

L'image de l'API embarque **GDAL** (version 3.8 ou plus) : c'est lui qui lit les fichiers
et les services de cartographie importés dans les calques (GeoJSON, KML, GeoPackage,
shapefile zippé, WFS, ArcGIS, Overpass). Vous n'avez rien à installer : il ajoute environ
**290 Mo** à l'image, à prévoir dans les 40 Go de disque.

Une source de plus de 2 000 objets devient un **calque lié** : Faufil la convertit en un
fichier PMTiles gardé sur le disque du serveur, dans le dossier `layers/` à côté des
images téléversées (`UPLOADS_DIR`). Comptez de quelques centaines de Ko à quelques
centaines de Mo par calque lié, selon la source. Une actualisation écrit le nouveau
fichier à côté de l'ancien et ne le remplace qu'une fois la conversion terminée : prévoyez
donc la place de deux versions du plus gros calque.

## 2. Un nom de domaine

Deux adresses doivent pointer vers l'adresse IP publique du serveur :

| Enregistrement DNS | Type | Valeur |
|---|---|---|
| `app.votre-domaine` | `A` (et `AAAA` si IPv6) | IP du serveur |
| `api.votre-domaine` | `A` (et `AAAA` si IPv6) | IP du serveur |

Les ports **80** et **443** du serveur doivent être ouverts depuis Internet : Caddy en
a besoin pour obtenir les certificats HTTPS (Let's Encrypt). Aucun autre port ne doit
l'être.

Vérifiez depuis votre poste :

```bash
dig +short app.votre-domaine
dig +short api.votre-domaine
```

Les deux doivent répondre l'IP du serveur.

:::note Sans accès à Internet
Pour une instance sur un réseau fermé (box hors ligne), Let's Encrypt ne fonctionne
pas. Voir [Sécurité › Sans sortie Internet](/auto-hebergement/securite#sans-sortie-internet).
:::

## 3. Un compte d'envoi d'e-mails (SMTP)

Faufil envoie des e-mails : liens de connexion, invitations, réinitialisation de mot de
passe. Il vous faut un relais SMTP : celui de votre hébergeur de messagerie, ou un
service d'envoi transactionnel. Notez :

- l'hôte et le port (souvent `587`, ou `465` en TLS direct) ;
- l'identifiant et le mot de passe ;
- l'adresse d'expédition, par exemple `Faufil <faufil@votre-domaine>`.

Sans SMTP qui fonctionne, personne ne peut recevoir d'invitation.
