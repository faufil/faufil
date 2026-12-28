---
sidebar_position: 2
title: Se connecter
icon: log-in
description: Ouvrir un compte et se connecter.
share_title: "Se connecter à l'App Coordination"
share_description: "Se connecter par lien reçu par e-mail ou par mot de passe, et activer la double authentification."
---

# Se connecter à l'App Coordination

La connexion se fait par **lien magique** envoyé par e-mail, ou par **e-mail et mot de passe**.

1. **Ouvrez l'App Coordination dans le navigateur.**
2. **Saisissez votre e-mail.**\
   Puis ouvrez le lien magique reçu, ou saisissez votre mot de passe.
3. **Saisissez le code de double authentification, s'il est demandé.**

[L'écran de connexion de Faufil Coordination : les onglets Mot de passe et Lien magique, l'e-mail et le mot de passe](/img/captures/fr/coordination/connexion.webp)

Si vous avez activé la **double authentification (2FA, TOTP)** sur votre compte, un code à
6 chiffres vous est demandé ensuite, avec le lien magique comme avec le mot de passe.
L'activation est un choix personnel, aucune Organisation ne l'impose.

[L'écran Code de vérification : le code à 6 chiffres de l'application d'authentification, et Utiliser un code de secours](/img/captures/fr/coordination/double-authentification.webp)

## Régler son compte {#régler-son-profil}

Votre nom, votre photo, votre mot de passe, la double authentification et vos appareils.

1. **Cliquez sur votre nom, en haut à droite, puis sur Paramètres.**\
   La page **Mon compte** s'ouvre. Le menu de gauche mène à ses quatre rubriques.
2. **Modifiez un réglage.**\
   Le nom s'enregistre quand vous quittez le champ ou appuyez sur Entrée, la photo dès que vous
   l'avez choisie. **Enregistré** s'affiche quand le serveur a accepté le changement. Sinon, la
   raison s'affiche sous le réglage.

**Exemple.** Claire Vernet active la double authentification avant d'ouvrir l'Opération du
massif.

:::reperes[Les quatre rubriques]

- **Profil** Votre photo, avec **Changer la photo** et **Retirer la photo**, et votre nom. La
  photo est visible des membres de vos organisations et de vos opérations. Sans photo, vos
  initiales s'affichent.
- **Connexion** **Mot de passe**, **Changer…** ouvre une fenêtre : le mot de passe actuel, puis
  le nouveau, de 8 caractères au moins. Un compte ouvert par lien magique voit **Choisir…**.
  **Double authentification**, **Activer** demande votre mot de passe, puis le code de votre
  application d'authentification. Gardez les **Codes de secours**, affichés une seule fois. En
  dessous, les [Applications autorisées](/app-coordination/applications-autorisees).
- **Appareils** Chaque appareil connecté à votre compte, par exemple « Chrome sur Linux » ou
  « App Terrain sur Android », avec sa dernière activité connue, ou à défaut sa date de
  connexion. L'appareil que vous utilisez porte **Cet appareil**.
- **Mes données** **Télécharger mes données** (voir plus bas), **Compter mes visites** pour ce
  navigateur, et **Supprimer mon compte**, voir la [FAQ](/ressources/faq#comment-supprimer-mon-compte-).

:::

**Déconnecter** coupe un appareil. **Déconnecter les autres** coupe tous les autres, après
confirmation. L'appareil perd l'accès tout de suite. Un téléphone efface les données de
l'App Terrain à son prochain contact avec le serveur.

La **langue** se change avec le bouton de langue, en haut de chaque page. Le choix vaut pour ce
navigateur.

### Télécharger mes données {#télécharger-mes-données}

Un fichier zip avec votre compte, vos positions, vos messages et vos affectations.

1. **Dans Mon compte, rubrique Mes données, cliquez sur Télécharger.**
2. **Ouvrez le fichier `mes-donnees-faufil-<date>.zip`.**\
   Son fichier `LISEZMOI.txt` décrit chaque fichier.

**Exemple.** Gaël Morin télécharge ses données à la fin de la saison et y retrouve ses positions
et ses messages.

Le zip contient :

- `profil.json` : nom, e-mail, dates du compte, double authentification activée ou non ;
- `appartenances.json` : Organisations et Opérations, avec votre rôle et les dates ;
- `appareils-et-sessions.json` : sessions, appareils inscrits aux notifications, balises ;
- `affectations.csv` : Opération, Moyen, début et fin de chaque Affectation ;
- `positions.csv` : vos relevés de position ;
- `messages.csv` : les messages que vous avez écrits, et le nom de leurs fichiers joints ;
- `journal.csv` : les entrées du Journal dont vous êtes l'auteur ;
- `alertes-et-sorties.csv` : vos SOS, vos alertes et vos Sorties en solo.

Le fichier est préparé pendant le téléchargement : rien n'est gardé sur le serveur. Un seul
téléchargement à la fois par personne. Si un autre est en cours, ou si le serveur prépare déjà
trop d'exports, le message **Un export est déjà en cours. Réessayez dans un moment.** s'affiche.

Les fichiers joints aux messages ne sont pas dans le zip, seulement leur nom. Pour une entrée
automatique du Journal, seul son code est donné : sa description peut nommer une autre
personne.

## Sur un téléphone {#sur-un-téléphone}

Sous 768 pixels de large, les pages hors d'une Opération tiennent sur une colonne.

- L'Organisation s'affiche en haut de la page **Opérations**. Touchez-la pour en changer. Le
  bouton à sa droite ouvre le menu de l'Organisation : Personnes, modèles, matériel, identité,
  consommation et réglages.
- Les Opérations ouvertes, en préparation et clôturées forment trois listes, l'une sous l'autre.
  Chaque carte montre le statut, le nombre de moyens et de personnes. **Créer** ouvre la fenêtre de
  création.
- Les tableaux deviennent des lignes. Les actions d'une ligne sont dans son menu **⋯**.
- **Mon compte** affiche ses quatre rubriques l'une sous l'autre, sans menu à gauche.
