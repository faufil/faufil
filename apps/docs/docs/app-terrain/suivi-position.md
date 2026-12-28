---
app: true
sidebar_position: 4
title: Suivi de position
icon: locate-fixed
description: Ce que le téléphone partage, et quand.
motsCles: [GPS, localisation, géolocalisation]
share_description: "Quand la position part, ce qui se passe écran verrouillé ou sans réseau, et les autorisations à donner."
---

# Suivi de position

L'App Terrain envoie votre position en continu, y compris quand l'écran est verrouillé. Sans
réseau, les positions sont gardées sur le téléphone et envoyées au retour du réseau.

## Premier-plan vs arrière-plan

:::reperes

- **Premier plan** L'app est ouverte à l'écran.
- **Arrière-plan** L'app est fermée ou l'écran verrouillé. Le suivi continue.

:::

Pour que l'arrière-plan fonctionne, réglez la localisation sur **Toujours**.

## Autorisations à accorder

### Android

**Localisation : Toujours autoriser.**

Laissez l'optimisation de batterie active : le suivi marche avec elle. Si votre position cesse
de partir quand l'app est en arrière-plan, **Plus › Diagnostic** propose en dernier recours
**Ignorer l'optimisation de batterie**. L'app consomme alors nettement plus de batterie.

[La demande de position d'Android pour Faufil Terrain, avant le réglage Toujours autoriser](/img/captures/fr/terrain/autoriser-la-position-android.webp)

### iOS

**Localisation : Toujours.**

[L'écran Partage de position de Faufil, puis la demande de position de l'iPhone](/img/captures/fr/terrain/autoriser-la-position-iphone.webp)

## La notification de suivi (Android)

Elle s'affiche tant que le téléphone capte votre position. Elle **disparaît en Pause** (statut
Indisponible), puisqu'aucune position n'est alors captée. Voir
[Statuts et pause](/equipe/statuts-et-pause#se-mettre-en-pause).

Au repos, il n'y a qu'une notification, dans la partie silencieuse du volet : le nom de
l'opération, votre statut et l'heure de la dernière position transmise, par exemple
« Disponible · position transmise à 14:31 ».

Une deuxième notification s'ajoute dans ces cas :

:::reperes

- **En route** Le nom du point de destination, la distance restante, l'heure de la dernière
  position et une barre de progression. Pastille verte.
- **Sans réseau** Depuis quelle heure le téléphone n'a plus de réseau. Vos positions partent au
  retour du réseau. Pastille orange.
- **Sortie en solo** L'heure du prochain Check-in. En route, la destination reste en titre et le
  Check-in passe dans le texte.

:::

Un appui dessus ouvre la **Carte** s'il y a une destination, sinon l'onglet **Moi**. Une
**alerte d'arrivée** (sonore) se déclenche quand vous atteignez le point. Voir aussi
**[Notifications](/app-terrain/notifications)**.

## Vérifier la transmission

L'onglet **Plus** affiche une pastille dans la carte **Transmission de position**.

:::reperes

- **Position transmise** Vert. Le serveur a reçu une position depuis l'ouverture de l'app.
- **En attente d'envoi** Orange. Rien n'est encore parti depuis l'ouverture de l'app. C'est
  normal juste après l'avoir rouverte : la pastille passe au vert au premier envoi.
- **Position périmée** Orange. Les derniers envois ont échoué.
- **Position non transmise** Vous êtes en Pause.

:::

Un appui sur la pastille ouvre le détail : la **Fréquence**, le **Dernier envoi**, la
**Précision GPS** et la **Batterie**, avec **Envoyer ma position maintenant**. L'heure du dernier
envoi est gardée quand vous rouvrez l'app, tant que vous restez sur la même opération.

[Le détail Transmission de position : Dernier envoi il y a 29 s, Précision GPS 5 m](/img/captures/fr/terrain/dernier-envoi.webp)

## Mettre le suivi en pause

Voir **[Se mettre en Pause](/equipe/statuts-et-pause#se-mettre-en-pause)**.

## Hors réseau

Voir **[Hors ligne](/carte/hors-ligne)** : préparer la carte avant une zone blanche, et ce qui
marche sans réseau.

## Opération d'essai : un suivi visible {#opération-dessai}

Dans une Opération d'essai, le suivi se voit sur le téléphone tant que votre rôle partage la
position :

- **iPhone** : le repère de localisation d'iOS reste dans la barre d'état.
- **Android** : la notification de l'Opération montre le suivi. Pour entrer dans l'Opération,
  autorisez les notifications. Sinon, l'écran **Autorisez les notifications** ouvre les réglages
  du téléphone. Si vous les coupez ensuite, le suivi continue (une Sortie en solo ou un SOS peut
  en dépendre) et le bandeau **Notifications coupées** propose **Autoriser**.
- **Signaler un usage abusif** reste dans l'onglet **Plus** tant que vous êtes dans l'Opération.
  Le lien ouvre un e-mail vers hello@faufil.org avec l'identifiant de l'Opération.

Un Observateur ne partage pas sa position : rien de cela ne le concerne.

Ces protections rendent le suivi visible. Elles n'empêchent pas une personne qui tient le
téléphone déverrouillé de tout accepter.

### Vous ne savez pas pourquoi Faufil est sur votre téléphone ? {#faufil-sur-votre-téléphone}

- Quittez l'Opération : onglet **Plus**, **Sortir de l'Opération**.
- Coupez la position : dans les réglages du téléphone, refusez la localisation à Faufil.
- Désinstallez l'app.
- Écrivez à hello@faufil.org, ou touchez **Signaler un usage abusif** dans l'onglet **Plus**.

## Sans autorisation de localisation

Si vous refusez la localisation, ou la coupez dans les réglages du téléphone, l'app **reste
utilisable** : Carte, Moi, Messages et Plus marchent normalement.

Un bandeau non bloquant rappelle que votre position n'est pas transmise et propose d'ouvrir les
réglages du téléphone (**Autoriser**). Votre moyen reste visible pour l'équipe, sans position propre, comme un
moyen sans téléphone.

Dès que vous accordez l'autorisation, le bandeau disparaît. Le suivi démarre au retour au premier
plan, sans autre geste.

:::warning Ma position ne remonte pas
Voir **[Dépannage](/app-terrain/depannage)** : c'est presque toujours une question
d'autorisation.
:::
