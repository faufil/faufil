---
app: true
sidebar_position: 2
title: Se connecter
icon: log-in
description: Rejoindre une Opération depuis son téléphone.
motsCles: [mot de passe, mot de passe oublié, identifiant]
share_title: "Se connecter à l'App Terrain"
share_description: "Entrer avec un QR code ou un compte, et choisir le serveur de son organisation."
---

# Se connecter à l'App Terrain

## Le plus simple : un QR code

Avec le QR code de la coordination, vous entrez sans mot de passe. Voir
**[Inviter](/equipe/inviter#rejoindre-avec-un-qr-code)**.

## Choisir le serveur :pastille[Auto-hébergement]

L'appareil est connecté à **un serveur à la fois** : l'offre managée Faufil, ou une **box
auto-hébergée**. Pour une box, touchez **Utiliser un autre serveur**, puis :

- **Boîtier local** pour une box sur le réseau local, avec son adresse IP ;
- **Mon serveur** pour un serveur sur Internet, avec son adresse en `https://`.

Touchez ensuite **Utiliser ce serveur**.

[Choisir le serveur : Mon serveur coché, l'adresse faufil.exemple.org, puis Utiliser ce serveur](/img/captures/fr/terrain/changer-de-serveur.webp)

Changer de serveur ré-enregistre l'appareil, et donc ses
[notifications](/app-terrain/notifications).

## Deux méthodes de connexion

En haut de l'écran, choisissez **Mot de passe** ou **Lien magique**.

:::reperes

- **Lien magique** Saisissez votre e-mail. Un lien de connexion vous est envoyé, et l'écran
  rappelle l'adresse. Ouvrez-le sur le téléphone pour créer la session. **Renvoyer le lien**
  devient possible au bout d'une minute ; **Changer d'adresse** revient au champ e-mail.
  L'e-mail saisi reste quand vous passez de **Mot de passe** à **Lien magique**.
- **Mot de passe** Saisissez votre e-mail et votre mot de passe. **Mot de passe oublié ?** mène
  à la réinitialisation : votre e-mail, puis un nouveau mot de passe.

:::

[L'écran de connexion : Mot de passe ou Lien magique, puis le choix du thème et la version en bas](/img/captures/fr/terrain/connexion.webp)

## Choisir le thème

En bas de l'écran de connexion, choisissez **Système**, **Clair** ou **Sombre**. Le choix
s'applique tout de suite et reste après la connexion. Vous le retrouvez dans **Plus**.

La version de l'app est affichée dessous.

## Quand l'opération est clôturée

Dès que l'opération est clôturée, l'App Terrain arrête le suivi de votre position et l'indique
par un bandeau « Opération clôturée ». Rien n'est à faire de votre côté.

## Double authentification (2FA)

Si elle est activée, un écran de défi apparaît après la connexion, par mot de passe comme par
lien magique. Il propose deux modes :

:::reperes

- **Un code TOTP** Depuis votre application d'authentification (Google Authenticator,
  Aegis…).
- **Un code de secours** Avec le lien **Utiliser un code de secours**.

:::

[L'écran de défi : le champ Code de vérification, puis Utiliser un code de secours](/img/captures/fr/terrain/code-de-verification.webp)

## Gérer / supprimer son compte

Dans **Plus**, vous **voyez** votre compte (organisation, rôle, serveur, versions) et vous
pouvez **vous déconnecter**. Le seul changement possible sur votre profil est la photo, voir
[Mettre ou changer votre photo](/app-terrain/utilisation#mettre-ou-changer-votre-photo).

La **suppression de compte** se fait directement dans l'app, depuis **Plus › Compte et données**.
Voir [Comment supprimer mon compte ?](/ressources/faq#comment-supprimer-mon-compte-).

:::tip
Le lien magique s'ouvre directement dans l'app si elle est installée. S'il ouvre le navigateur,
revenez à l'app et réessayez depuis le même téléphone.
:::
