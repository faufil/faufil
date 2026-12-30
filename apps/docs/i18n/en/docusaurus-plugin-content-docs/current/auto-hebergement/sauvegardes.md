---
sidebar_position: 7
title: Back up and restore
icon: archive
description: "Back up the database and restore it."
share_description: "Back up a Faufil instance's database, send the copies off the server and restore them."
pastilles: [Auto-hébergement]
---

# Back up and restore

## What is backed up {#ce-qui-est-sauvegardé}

Every night at 03:00 UTC, the database is copied to the server's backup volume. Faufil
keeps 7 daily and 4 weekly backups.

Every update also starts with a backup. Its name ends in `-update.dump`, and
`./deploy/faufil backup --list` marks it "avant mise à jour" (before update). It is kept
for 7 days, even when other backups are made the same day. Older backups are only
cleaned up once the migrations have passed: an update that stops earlier removes none.

Not in this backup:

- `deploy/.env`: keep a separate copy, see
  [Installation](/auto-hebergement/installation);
- uploaded files, in the `faufil_uploads` Docker volume: profile photos, logos, Message
  attachments and linked layers. They go to the offsite copy (see below). Without an
  offsite copy, to make an archive of them in the current folder:

  ```bash
  docker run --rm -v faufil_uploads:/data:ro -v "$PWD":/out alpine \
    tar czf /out/uploads.tar.gz -C /data .
  ```

Run a backup by hand, for example before an important operation:

```bash
./deploy/faufil backup
```

## Copy backups off the server {#copier-les-sauvegardes-hors-du-serveur}

A backup on the same disk disappears with it. Send it elsewhere. Faufil can do this
with **restic**, which encrypts the data, to S3-compatible storage or another server.
Set in `deploy/.env`:

| Variable | Role |
|---|---|
| `RESTIC_REPOSITORY` | Destination, for example `s3:https://s3.provider.example/my-bucket` |
| `RESTIC_PASSWORD` | Encryption key. **Without it, backups are unreadable**: keep it off the server too |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | Access to the S3 storage |

Each offsite copy holds the database backup and the uploaded files. restic only sends
new or changed files.

The offsite copy follows the same retention: 7 daily and 4 weekly backups, and 7 days for
update backups. The oldest are removed after each nightly backup or successful update, so
the destination must allow deletion. If it refuses, the
offsite copy is reported as failed; the local backup is still good.

## Restore {#restaurer}

```bash
./deploy/faufil backup --list      # list available backups
./deploy/faufil restore <file>
```

The command asks for confirmation and stops the API. It then restores the backup into
a new database, without touching the one in service. Once the backup has been read in
full, the new database takes the place of the old one and the command restarts
everything. The old database is kept under the name `faufil_before_restore` until the
next restore. Any answer other than `o` or `oui` changes nothing.

If the backup is truncated or unreadable, the command stops with an error. The database
in service has not changed, and the command restarts the services on it.

The disk needs room for a second database during the restore, then for as long as
`faufil_before_restore` exists. If there is not enough room, the restore fails and the
database in service stays.

If the backup comes from the offsite copy (see the next section), the command then asks
whether to replace the uploaded files too. Answer anything other than `o` to restore
the database only.

### Go back to the previous database {#revenir-à-la-base-davant}

```bash
./deploy/faufil restore --undo
```

The database from before the restore goes back in service. The one from the backup
takes the name `faufil_before_restore`: run the command again to put it back.

### Delete the previous database {#supprimer-la-base-davant}

To free the space without waiting for the next restore:

```bash
docker exec faufil-postgres-1 psql -U faufil -d postgres -c 'DROP DATABASE faufil_before_restore WITH (FORCE)'
```

After that, `./deploy/faufil restore --undo` has nothing left to put back.

:::warning Don't use `pg_restore` alone
The database uses TimescaleDB: a restore must be wrapped in
`timescaledb_pre_restore()` and `timescaledb_post_restore()`, or the position tables
break. `./deploy/faufil restore` does it for you.
:::

## Start over on a new server {#repartir-sur-un-nouveau-serveur}

If the server is lost, you need your copy of `deploy/.env` and the restic offsite copy.

1. On the new server, install Docker and get Faufil as for an
   [installation](/auto-hebergement/installation) (step 1). Don't run
   `./deploy/faufil init`.
2. Put your copy of `deploy/.env` back in the `deploy/` folder. It holds the instance's
   secrets and the access to the offsite copy (`RESTIC_REPOSITORY`, `RESTIC_PASSWORD`).
3. Point the domain names to the new server's address.
4. List the offsite copies, then bring back the latest one:

   ```bash
   ./deploy/faufil fetch           # lists the offsite copies
   ./deploy/faufil fetch latest    # or the ID of a copy from the list
   ```

   The database backup joins the local backups, with its files. The command prints the
   name to restore. The fetched files take space in the backup volume until retention
   removes that backup.
5. Restore it:

   ```bash
   ./deploy/faufil restore <file>
   ```

   Answer `o` to both questions: the database, then the files. The first time, building
   the images takes several minutes. The new server's empty database is kept under the
   name `faufil_before_restore`: you can [delete it](#supprimer-la-base-davant).
6. Check: `./deploy/faufil status`, then open Faufil Coordination, sign in and open an
   Operation with photos or attachments.

An offsite copy made before Faufil added the files to it holds only the database:
`fetch` says so, and only the database is restored.

## Test {#tester}

Check that your backups can be restored. Once a quarter, restore the latest one on a
test machine and open Faufil Coordination.

This mechanism does not provide high availability. There is no replication, and you can
lose up to a day of data.
