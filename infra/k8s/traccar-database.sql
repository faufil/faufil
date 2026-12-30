-- Compte et base du Traccar de l'instance, dans le Postgres de Faufil. Lu par
-- scripts/deploy.sh (apply_traccar), qui pose d'abord `\set pw <mot de passe>`. Se rejoue
-- sans effet de bord à chaque déploiement.

-- Le mot de passe est en clair dans les commandes ci-dessous : ni le journal (même en cas
-- d'erreur) ni pg_stat_statements ne doivent les garder.
SET log_statement = 'none';
SET log_min_duration_statement = -1;
SET log_min_error_statement = panic;
SET pg_stat_statements.track_utility = off;

SELECT format('CREATE ROLE traccar LOGIN PASSWORD %L', :'pw')
	WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'traccar') \gexec
SELECT format('ALTER ROLE traccar LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L', :'pw') \gexec

SELECT 'CREATE DATABASE traccar OWNER traccar'
	WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'traccar') \gexec

-- Seul le compte `traccar` (et l'administrateur) entre dans la base `traccar`. Dans l'autre
-- sens, le compte `traccar` peut ouvrir une session sur la base `navis` (droit par défaut de
-- PUBLIC) mais n'y lit aucune table : elles appartiennent à `navis` et rien n'y est accordé
-- à PUBLIC.
REVOKE ALL ON DATABASE traccar FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE traccar TO traccar;
