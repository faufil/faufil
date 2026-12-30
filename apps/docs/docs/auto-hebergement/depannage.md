---
sidebar_position: 11
title: Dépannage
icon: life-buoy
description: "Régler les problèmes courants d'une instance."
share_description: "Régler les problèmes courants d'une instance Faufil : certificat, e-mails, mise à jour arrêtée, disque plein."
pastilles: [Auto-hébergement]
---

# Dépannage

Le premier réflexe : `./deploy/faufil status`, puis `./deploy/faufil logs <service>`.

## Le navigateur affiche une erreur de certificat

Caddy n'a pas obtenu de certificat. Lisez `./deploy/faufil logs caddy`. Causes
fréquentes :

- le DNS de `app.` ou `api.` ne pointe pas encore vers le serveur (la propagation peut
  prendre une heure) ;
- le port 80 ou 443 est fermé par le pare-feu du serveur ou de l'hébergeur ;
- trop d'essais ratés : Let's Encrypt bloque temporairement le domaine. Corrigez la
  cause, puis attendez une heure.

## L'App Coordination s'ouvre mais affiche « serveur injoignable »

- `./deploy/faufil logs api` : l'API a peut-être refusé de démarrer à cause d'une
  variable invalide. Le message la nomme.
- Vérifiez que `https://api.votre-domaine/health` répond `{"status":"ok", …}`.

## Personne ne reçoit les e-mails

- Vérifiez `SMTP_*` dans `deploy/.env`, puis `./deploy/faufil logs api` au moment d'un
  envoi.
- Le port 587 ou 465 est parfois bloqué en sortie par l'hébergeur : demandez-lui de
  l'ouvrir.
- Ajoutez les enregistrements SPF et DKIM de votre relais sur le domaine de
  l'expéditeur, sinon les messages finissent en indésirables.

## La mise à jour s'arrête sur « git pull a échoué »

Le dossier contient des modifications locales qui touchent les mêmes fichiers que la
nouvelle version (`deploy/Caddyfile` modifié à la main, par exemple), ou l'instance est
figée sur une version. `git status` montre lesquelles. Rien n'a été modifié, l'ancienne
version tourne toujours. Voir
[Mettre à jour › Choisir une version](/auto-hebergement/mise-a-jour#choisir-une-version).

Si vous aviez ajouté une ligne `tls` dans `deploy/Caddyfile` pour un certificat
interne, annulez-la (`git checkout deploy/Caddyfile`), puis suivez
[Sécurité › Utiliser un certificat interne](/auto-hebergement/securite#utiliser-un-certificat-interne).

## La commande s'arrête sur « Caddy refuse deploy/Caddyfile ou le certificat »

Caddy a relu sa configuration avant de redémarrer et l'a refusée. Le message de Caddy,
juste au-dessus, nomme le fichier ou la ligne en cause : un certificat absent de
`deploy/certs/`, une clé qui ne correspond pas au certificat, une erreur dans
`deploy/Caddyfile`. Rien n'a été redémarré, le proxy en service continue de tourner.
Corrigez, puis relancez la même commande.

## La mise à jour s'est arrêtée sur une migration

L'ancienne version tourne toujours. Lisez `./deploy/faufil logs migrate`. Si le message
n'est pas clair, ouvrez un [ticket sur
GitHub](https://github.com/faufil/faufil/issues) avec ce journal (sans `deploy/.env`).
Pour revenir en arrière : [Mettre à jour › Revenir en arrière](/auto-hebergement/mise-a-jour#revenir-en-arrière).

## Le disque se remplit

La page **Santé** de l'administration estime la date à laquelle il sera plein.
Les positions sont la plus grosse table. Agrandissez le disque avant qu'il soit plein.
La page **Données** purge tout l'historique de position de l'instance d'un coup, toutes
Opérations confondues : c'est une remise à zéro, pas un nettoyage sélectif.

## J'ai perdu l'accès Gestionnaire d'instance

Si un autre compte est Gestionnaire d'instance, il peut vous rendre le rôle. Sinon,
ajoutez dans `deploy/.env` `FAUFIL_INITIAL_INSTANCE_MANAGER_EMAIL=<votre e-mail>` et
relancez `./deploy/faufil start` : au démarrage, si l'instance n'a plus aucun Gestionnaire d'instance, ce
compte existant le devient. Retirez la ligne ensuite.
