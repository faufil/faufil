---
sidebar_position: 5
title: Update
icon: rotate-ccw-clock
description: "Move the instance to a new version."
share_description: "Move a self-hosted Faufil instance to a new version, with the backup taken first."
pastilles: [Auto-hébergement]
---

# Update

An update is one command:

```bash
cd /opt/faufil
./deploy/faufil update
```

It runs these steps, and stops at the first problem:

1. a **backup** of the database;
2. fetching the new code (`git pull`);
3. rebuilding the images;
4. the database **migrations**;
5. restarting the services.

If the migrations fail, the API is not restarted on a half-migrated database: the old
version keeps running. Read the message, then see
[Troubleshooting](/auto-hebergement/depannage).

## Choose a version {#choisir-une-version}

By default, `update` takes the latest code of the tracked branch. To move to a
specific version:

```bash
./deploy/faufil update <version>
```

An instance pinned to a version by `git checkout` no longer follows a branch:
`./deploy/faufil update` then stops without changing anything. Give the version, or the
branch name (`main`) to follow it again.

## Hear about updates {#suivre-les-mises-à-jour}

The Faufil project can neither see nor update your instance for you. Watch
[the repository on GitHub](https://github.com/faufil/faufil) (*Watch › Custom › Releases* and *Security alerts*): security fixes are
announced there. Apply them without delay, especially those about sign-in or
positions.

Also keep the server's system (`apt upgrade`) and Docker up to date.

## Roll back {#revenir-en-arrière}

A database migration cannot be undone. To go back to the previous version, with the
database as it was before the update:

1. `./deploy/faufil backup --list`: the backup made by `update` ends in `-update.dump`
   and is marked "avant mise à jour" (before update). Take the one from the update to
   undo. It is kept for 7 days.
2. `./deploy/faufil stop`
3. `git checkout <previous version>`
4. `./deploy/faufil restore <backup>`: the command replaces the database, then restarts
   every service.

Anything entered since that backup is lost.

See [Back up and restore](/auto-hebergement/sauvegardes).
