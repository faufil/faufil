---
sidebar_position: 5
title: Mettre à jour
icon: rotate-ccw-clock
description: "Passer l'instance à une nouvelle version."
share_description: "Passer une instance Faufil auto-hébergée à une nouvelle version, avec la sauvegarde faite avant."
pastilles: [Auto-hébergement]
---

# Mettre à jour

Une mise à jour se fait en une commande :

```bash
cd /opt/faufil
./deploy/faufil update
```

Elle enchaîne, et s'arrête au premier problème :

1. une **sauvegarde** de la base ;
2. la récupération du nouveau code (`git pull`) ;
3. la reconstruction des images ;
4. les **migrations** de la base ;
5. le redémarrage des services.

Si les migrations échouent, l'API n'est pas relancée sur une base à moitié migrée :
l'ancienne version continue de tourner. Lisez le message, puis voyez
[Dépannage](/auto-hebergement/depannage).

## Choisir une version

Par défaut, `update` prend le dernier code de la branche suivie. Pour passer à une
version précise :

```bash
./deploy/faufil update <version>
```

Une instance figée sur une version par `git checkout` ne suit plus de branche :
`./deploy/faufil update` s'arrête alors sans rien changer. Donnez la version, ou le nom
de la branche (`main`) pour la suivre à nouveau.

## Suivre les mises à jour

Le projet Faufil ne peut ni voir ni mettre à jour votre instance à votre place. Suivez
[le dépôt sur GitHub](https://github.com/faufil/faufil) (*Watch › Custom › Releases* et *Security alerts*) : les correctifs de
sécurité y sont annoncés. Appliquez-les sans attendre, en particulier ceux qui touchent
à la connexion ou aux positions.

Pensez aussi à mettre à jour le système du serveur (`apt upgrade`) et Docker.

## Revenir en arrière

Une migration de base ne se défait pas. Pour revenir à la version précédente, avec
la base telle qu'elle était avant la mise à jour :

1. `./deploy/faufil backup --list` : la sauvegarde faite par `update` finit par
   `-update.dump` et porte la mention « avant mise à jour ». Prenez celle de la mise à
   jour à défaire. Elle reste 7 jours.
2. `./deploy/faufil stop`
3. `git checkout <version précédente>`
4. `./deploy/faufil restore <sauvegarde>` : la commande remplace la base puis relance
   tous les services.

Ce qui a été saisi depuis cette sauvegarde est perdu.

Voir [Sauvegarder et restaurer](/auto-hebergement/sauvegardes).
