---
sidebar_position: 7
title: Sauvegarder et restaurer
icon: archive
description: "Sauvegarder la base et la restaurer."
share_description: "Sauvegarder la base d'une instance Faufil, envoyer les copies hors du serveur et les restaurer."
pastilles: [Auto-hébergement]
---

# Sauvegarder et restaurer

## Ce qui est sauvegardé

Chaque nuit à 03:00 UTC, la base de données est copiée dans le volume de sauvegarde
du serveur. Faufil garde 7 sauvegardes quotidiennes et 4 hebdomadaires.

Chaque mise à jour commence aussi par une sauvegarde. Son nom finit par `-update.dump`,
et `./deploy/faufil backup --list` la marque « avant mise à jour ». Elle est gardée
7 jours, même si d'autres sauvegardes sont faites le même jour. Les anciennes
sauvegardes ne sont triées qu'une fois les migrations passées : une mise à jour qui
s'arrête avant n'en supprime aucune.

Ne sont pas dans cette sauvegarde :

- `deploy/.env` : gardez-en une copie à part, voir
  [Installation](/auto-hebergement/installation) ;
- les fichiers envoyés, dans le volume Docker `faufil_uploads` : photos de profil,
  logos, pièces jointes des Messages et calques liés. Ils partent dans la copie
  externe (voir plus bas). Sans copie externe, pour en faire une archive dans le
  dossier courant :

  ```bash
  docker run --rm -v faufil_uploads:/data:ro -v "$PWD":/out alpine \
    tar czf /out/uploads.tar.gz -C /data .
  ```

Lancer une sauvegarde à la main, par exemple avant une opération importante :

```bash
./deploy/faufil backup
```

## Copier les sauvegardes hors du serveur

Une sauvegarde sur le même disque disparaît avec lui. Envoyez-la ailleurs. Faufil sait
le faire avec **restic**, qui chiffre les données, vers un stockage compatible S3 ou
un autre serveur. Renseignez dans `deploy/.env` :

| Variable | Rôle |
|---|---|
| `RESTIC_REPOSITORY` | Destination, par exemple `s3:https://s3.fournisseur.example/mon-bucket` |
| `RESTIC_PASSWORD` | Clé de chiffrement. **Sans elle, les sauvegardes sont illisibles** : gardez-la aussi hors du serveur |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | Accès au stockage S3 |

Chaque copie externe contient la sauvegarde de la base et les fichiers envoyés. restic
n'envoie que les fichiers nouveaux ou modifiés.

La copie externe garde les mêmes durées : 7 sauvegardes quotidiennes et 4
hebdomadaires, et 7 jours pour celles des mises à jour. Les plus anciennes sont
supprimées après chaque sauvegarde de la nuit ou mise à jour réussie, donc la
destination doit autoriser la suppression. Si elle la refuse, la copie externe est
signalée en échec ; la sauvegarde locale reste bonne.

## Restaurer

```bash
./deploy/faufil backup --list      # voir les sauvegardes disponibles
./deploy/faufil restore <fichier>
```

La commande demande confirmation et arrête l'API. Elle restaure ensuite la sauvegarde
dans une base neuve, sans toucher à la base en service. Une fois la sauvegarde lue en
entier, la base neuve prend la place de l'ancienne et la commande relance tout.
L'ancienne base est gardée sous le nom `faufil_before_restore` jusqu'à la restauration
suivante. Toute autre réponse que `o` ou `oui` ne modifie rien.

Si la sauvegarde est coupée ou illisible, la commande s'arrête en erreur. La base en
service n'a pas changé, et la commande relance les services dessus.

Il faut sur le disque la place d'une deuxième base pendant la restauration, puis tant
que `faufil_before_restore` existe. Si la place manque, la restauration échoue et la
base en service reste.

Si la sauvegarde vient de la copie externe (voir la section suivante), la commande
demande ensuite si elle doit aussi remplacer les fichiers envoyés. Répondez autre
chose que `o` pour ne restaurer que la base.

### Revenir à la base d'avant

```bash
./deploy/faufil restore --undo
```

La base d'avant la restauration revient en service. Celle de la sauvegarde prend le nom
`faufil_before_restore` : relancez la commande pour la remettre.

### Supprimer la base d'avant

Pour libérer la place sans attendre la restauration suivante :

```bash
docker exec faufil-postgres-1 psql -U faufil -d postgres -c 'DROP DATABASE faufil_before_restore WITH (FORCE)'
```

Ensuite, `./deploy/faufil restore --undo` n'a plus rien à remettre.

:::warning N'utilisez pas `pg_restore` seul
La base utilise TimescaleDB : une restauration doit être encadrée par
`timescaledb_pre_restore()` et `timescaledb_post_restore()`, sinon les tables de
positions sont cassées. `./deploy/faufil restore` le fait pour vous.
:::

## Repartir sur un nouveau serveur

Si le serveur est perdu, il vous faut la copie de `deploy/.env` et la copie externe
restic.

1. Sur le nouveau serveur, installez Docker et récupérez Faufil comme pour une
   [installation](/auto-hebergement/installation) (étape 1). Ne lancez pas
   `./deploy/faufil init`.
2. Remettez votre copie de `deploy/.env` dans le dossier `deploy/`. Elle contient les
   secrets de l'instance et l'accès à la copie externe (`RESTIC_REPOSITORY`,
   `RESTIC_PASSWORD`).
3. Faites pointer les noms de domaine vers l'adresse du nouveau serveur.
4. Listez les copies externes, puis rapatriez la plus récente :

   ```bash
   ./deploy/faufil fetch           # liste les copies externes
   ./deploy/faufil fetch latest    # ou l'identifiant d'une copie de la liste
   ```

   La sauvegarde de la base rejoint les sauvegardes locales, avec ses fichiers.
   La commande affiche le nom à restaurer. Les fichiers rapatriés occupent de la
   place dans le volume de sauvegarde jusqu'à ce que la rétention efface cette
   sauvegarde.
5. Restaurez-la :

   ```bash
   ./deploy/faufil restore <fichier>
   ```

   Répondez `o` aux deux questions : la base, puis les fichiers. La première fois, la
   construction des images prend plusieurs minutes. La base vide du nouveau serveur
   est gardée sous le nom `faufil_before_restore` : vous pouvez la
   [supprimer](#supprimer-la-base-davant).
6. Vérifiez : `./deploy/faufil status`, puis ouvrez l'App Coordination, connectez-vous
   et ouvrez une Opération avec des photos ou des pièces jointes.

Une copie externe faite avant que Faufil y ajoute les fichiers ne contient que la
base : `fetch` l'indique, et seule la base est restaurée.

## Tester

Vérifiez que vos sauvegardes se restaurent. Une fois par trimestre, restaurez la
dernière sur une machine de test et ouvrez l'App Coordination.

Ce mécanisme n'assure pas la haute disponibilité. Il n'y a pas de réplication, et vous
pouvez perdre jusqu'à une journée de données.
