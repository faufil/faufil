---
sidebar_position: 3
title: Installation
icon: power
description: "Installer l'instance et créer le premier compte."
share_description: "Installer une instance Faufil en quelques commandes sur votre serveur, puis créer le premier compte Gestionnaire d'instance."
pastilles: [Auto-hébergement]
---

# Installation

Comptez une vingtaine de minutes, dont quelques-unes à attendre la construction des
images. Toutes les commandes se lancent sur le serveur.

## 1. Récupérer Faufil

```bash
sudo mkdir -p /opt/faufil && sudo chown "$USER" /opt/faufil
git clone https://github.com/faufil/faufil.git /opt/faufil
cd /opt/faufil
```

Pour installer une version précise plutôt que la dernière, ajoutez
`git checkout <version>` (la liste est dans les
[Releases du dépôt](https://github.com/faufil/faufil/releases)).

## 2. Créer la configuration

```bash
./deploy/faufil init
```

Cette commande crée le fichier `deploy/.env` et y génère les secrets (clé de session,
mots de passe de la base et de MQTT). Relancée sur un fichier existant, elle complète
les secrets vides ou absents et laisse les autres valeurs telles quelles.

Ouvrez-le et remplissez les lignes marquées `TO FILL IN` :

```bash
nano deploy/.env
```

| Variable | Exemple | Rôle |
|---|---|---|
| `FAUFIL_DOMAIN` | `faufil.mon-asso.org` | Donne `app.faufil.mon-asso.org` et `api.faufil.mon-asso.org` |
| `ACME_EMAIL` | `admin@mon-asso.org` | Adresse prévenue par Let's Encrypt en cas de problème de certificat |
| `SMTP_HOST` / `SMTP_PORT` | `smtp.mon-hebergeur.fr` / `587` | Relais d'e-mails |
| `SMTP_USER` / `SMTP_PASSWORD` | | Identifiants SMTP |
| `SMTP_FROM` | `Faufil <faufil@mon-asso.org>` | Expéditeur des e-mails |

Pour choisir deux noms qui ne suivent pas la forme `app.` et `api.`, renseignez
`FAUFIL_APP_HOST` et `FAUFIL_API_HOST` à la place de `FAUFIL_DOMAIN`. Le reste est
facultatif. La liste complète est dans la
[Référence de configuration](/auto-hebergement/configuration).

:::warning Gardez une copie de `deploy/.env`
Ce fichier contient les secrets de votre instance. Conservez-en une copie hors du
serveur (gestionnaire de mots de passe, coffre chiffré). Ne le publiez jamais.
:::

## 3. Démarrer

```bash
./deploy/faufil start
```

Une ligne obligatoire restée vide arrête la commande, qui la nomme. Au premier
lancement, Faufil construit ses images depuis le code, applique les migrations de la
base, puis démarre tous les services. Caddy obtient ensuite les certificats HTTPS.

Vérifiez :

```bash
./deploy/faufil status
```

Tous les services doivent être `Up` (`healthy` pour l'API et la base), sauf `migrate`,
qui s'arrête avec `Exited (0)` une fois les migrations appliquées.

Depuis votre poste, `https://api.votre-domaine/health` doit répondre
`{"status":"ok", …}`.

## 4. Créer le premier compte

Tant qu'aucun compte n'existe, l'API écrit dans son journal un lien qui ouvre l'écran de
création avec un jeton de configuration :

```bash
./deploy/faufil logs api | grep '\[setup\]'
```

Ouvrez ce lien (`https://app.votre-domaine/setup#token=…`) dans un navigateur. L'écran
**Bienvenue sur Faufil** s'ouvre avec le **Jeton de configuration** déjà rempli. Sans ce
jeton, personne ne peut créer le premier compte, même en ouvrant l'adresse avant vous. Le
jeton change à chaque redémarrage de l'API. Pour en fixer un, renseignez
`FAUFIL_SETUP_TOKEN` (16 caractères au moins) dans `deploy/.env`. Remplissez ensuite :

- **Votre compte** : votre nom, votre e-mail et un mot de passe d'au moins
  8 caractères ;
- **Votre Organisation** : son nom et son identifiant, un nom court et unique.

Cliquez sur **Continuer**, choisissez l'activité de l'Organisation (**Général** d'office), puis
cliquez sur **Créer l'Organisation**. Vous arrivez connecté sur Faufil. Ce
compte est Admin de l'Organisation et **Gestionnaire d'instance** : il a accès à
l'administration de toute l'instance.

L'écran se ferme dès qu'un compte existe : personne ne pourra le rouvrir après vous.

## Et ensuite

- [Connecter les applications](/auto-hebergement/applications) de votre équipe.
- Vérifier que la [sauvegarde](/auto-hebergement/sauvegardes) tourne et la copier hors
  du serveur.
- Lire la page [Sécurité](/auto-hebergement/securite).
