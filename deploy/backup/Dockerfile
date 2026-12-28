# Backup of a self-hosted instance. Based on the database image: pg_dump and
# pg_restore are necessarily at the server's version. restic (static binary) is copied
# from its official image, with no download or dependency to install.
FROM restic/restic:0.17.3 AS restic

FROM timescale/timescaledb-ha:pg16
USER root
COPY --from=restic /usr/bin/restic /usr/local/bin/restic
COPY backup.sh /usr/local/bin/backup.sh
RUN chmod 0755 /usr/local/bin/backup.sh
ENTRYPOINT ["/usr/local/bin/backup.sh"]
CMD ["loop"]
