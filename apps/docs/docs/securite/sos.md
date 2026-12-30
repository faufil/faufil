---
title: SOS
sidebar_position: 1
app: true
icon: life-buoy
description: Prévenir la coordination que vous avez besoin d'aide.
motsCles: [perdu, perdue, blessé, urgence, au secours]
share_title: "Envoyer un SOS"
share_description: "Prévenir la coordination qu'une personne a besoin d'aide. Le SOS ne remplace pas l'appel aux secours."
pastilles: [App Terrain, App Coordination, Part au retour du réseau]
gestes: true
hide_table_of_contents: true
---

# SOS

:::danger
Faufil ne contacte pas les secours. En cas de danger immédiat, appelez-les d'abord.
:::

## À quoi ça sert

Le SOS prévient la coordination qu'une personne a besoin d'aide, en un geste. Il ouvre une Alerte
de niveau le plus haut, que les Responsables d'alerte reçoivent tout de suite.

Il prévient les personnes désignées dans l'Opération et s'ajoute à votre procédure habituelle,
sans la remplacer.

## Activer

Dans **Paramètres › SOS et solo**, un Admin règle le bouton SOS. Il est activé par
défaut, avec ou sans Sortie en solo.

Tant que l'Opération n'est pas « Ouverte », le bouton n'apparaît pas dans l'App Terrain, et la
carte des réglages le rappelle.

## Côté coordination

### :icone[siren] Traiter un SOS {#traiter-un-sos}

Il s'affiche en rouge plein sous l'en-tête de l'Opération, au-dessus de tous les onglets.

1. Cliquez sur **Prendre en charge** : l'escalade s'arrête.
2. Au besoin, choisissez un Moyen dans **Dépêcher un Moyen** : il part rejoindre celui en alerte.
3. Quand tout va bien, cliquez sur **Lever**, puis confirmez.

[Un SOS arrive à la coordination, il est pris en charge puis levé](/videos/app-coordination/sos.mp4 "Un SOS arrive, il est pris en charge puis levé. 19 secondes, sans son.")

**Exemple.** Patrouille Archiane envoie un SOS sous le Glandasse. Claire Vernet le prend en
charge et dépêche 4x4 Die.

:::details

Le bandeau apparaît sans recharger la page. Il indique le Moyen, depuis quand, qui l'a pris en
charge et la dernière position connue. Un clic sur la position centre la carte.

Ces gestes sont réservés aux Admin et Éditeurs. Chaque étape est écrite dans le Journal. À la
levée, le bandeau disparaît. La personne qui a envoyé le SOS reçoit **« SOS levé »** sur son
téléphone, sauf si c'est elle qui l'a levé.

Un SOS ne se ferme jamais tout seul. Il est levé par la personne qui l'a envoyé, par un
Responsable d'alerte ou par un Admin ou Éditeur.

Un SOS met fin à la Pause du Moyen concerné : son suivi de position reprend tout de suite et
continue après la levée du SOS. Pour remettre le Moyen en Pause, il faut le refaire.

:::

### :icone[bell-ring] Savoir qui est prévenu {#qui-est-prévenu}

Les Responsables d'alerte d'abord, puis tous les Admin et Éditeurs si personne ne s'en occupe.

:::reperes

- **Dès l'ouverture** Les Responsables d'alerte, par e-mail et par une notification de l'App
  Terrain. Tous les Admin et Éditeurs voient le bandeau.
- **Au bout de 10 minutes** Sans prise en charge, tous les Admin et Éditeurs de l'Opération.
- **Sans Responsable désigné** Tous les Admin et Éditeurs, dès l'ouverture.

:::

[Les réglages SOS et solo : Responsables d'alerte, bouton SOS, Sortie en solo et seuil de batterie](/img/captures/fr/coordination/sos-et-solo.webp)

**Exemple.** Olivier Tessier est Responsable d'alerte : son téléphone sonne le premier.

:::details

Les Responsables se désignent dans **Paramètres › SOS et solo**, voir
[Alertes et responsables](/securite/alertes#activer).

L'e-mail ne contient pas la position : elle se lit dans l'app. La notification de l'App Terrain
donne le nom de la personne et la distance qui vous en sépare, jamais la position. Voir [Ce qui fait sonner le téléphone](/app-terrain/notifications#ce-qui-fait-sonner-le-téléphone).

:::

## Côté terrain

### :icone[life-buoy] Envoyer un SOS {#envoyer-un-sos}

Le bouton rouge **SOS** est posé sur la carte, en haut à droite.

1. **Maintenez le bouton SOS appuyé 3 secondes.**\
   L'écran s'assombrit et un anneau se remplit autour d'un compte à rebours.
2. **Le téléphone vibre.**\
   Le SOS part et un écran rouge le confirme.
3. **Le panneau du SOS reste affiché.**\
   Il est rouge, **« SOS pas encore reçu »**, tant que la coordination ne l'a pas. Il passe au
   vert, **« SOS reçu à 15:04 »**, quand le serveur l'a confirmé, puis **« SOS pris en charge »**.

   Il montre une ligne par moyen d'envoi. Il est sur tous les onglets, au-dessus du bandeau
   d'état, et reste affiché si l'app est fermée puis rouverte.

[Appui de 3 secondes sur SOS, écran de confirmation, puis levée du SOS](/videos/app-terrain/sos.mp4 "18 secondes, sans son.")

**Exemple.** Gaël Morin se tord la cheville au Pas de la Roche et maintient **SOS** jusqu'à la
vibration.

:::details

Le bouton ne bouge jamais, quoi que la carte affiche : destination, navigation, bandeau ou Sortie
en solo.

Si vous relâchez avant 3 secondes, rien n'est envoyé et l'écran affiche **« SOS non envoyé »**.

Le bouton n'apparaît que si un moyen vous est affecté : le SOS part d'un moyen. Il disparaît
quand le serveur répond que vous n'en avez pas. Tant que l'app n'a pas eu cette réponse, au
démarrage ou sans réseau, le bouton reste affiché. Un SOS déjà envoyé reste affiché et peut être
levé, même si votre moyen vous est retiré.

:::

### :icone[circle-check] Lever son SOS {#lever-son-sos}

Quand tout va bien, le panneau du SOS permet de le lever.

1. Sur le panneau du SOS, touchez **Lever le SOS**.
2. Confirmez.

[Le panneau vert SOS reçu, avec Lever le SOS, au-dessus de la Sortie en solo](/img/captures/fr/terrain/sos-bandeau.webp "© IGN")

**Exemple.** Gaël Morin rejoint l'Abri de Valcroissant à pied et lève son SOS.

:::details

Le panneau passe à **« SOS pris en charge »** quand quelqu'un s'en occupe, avec son nom :
« Claire Vernet s'en occupe ».

Sur la carte, le bouton affiche **Reçu** (**En attente** pendant l'envoi, **Non parti** sans
réseau) : touchez-le pour revoir l'état du SOS. Si la coordination lève le SOS de son côté, le
panneau laisse place à
**« SOS levé »** : « La coordination a levé votre SOS. » Touchez **Fermer** pour le retirer.
App fermée, une notification **« SOS levé »** vous prévient.

:::

## Sans réseau

- **Sans réseau, le SOS part-il ?** Il est mis en attente et part dès que le réseau revient.
  Aucune notification ne part avant : en zone blanche, la coordination ne le sait pas.
- **Le SOS part-il par SMS ?** Non, même si un numéro est réglé dans l'Opération. Sans internet,
  prévenez aussi par un autre moyen : appel, radio ou SMS écrit à la main.
- **D'autres envois attendaient déjà.** Le SOS part avant eux : points, messages et changements
  de statut.
- **Le panneau dit « SOS non parti ».** Aucun moyen d'envoi ne peut le porter : personne n'est
  prévenu. Il passe à **« SOS pas encore reçu »** dès que le réseau revient, puis à
  **« SOS reçu à … »** seulement quand la coordination l'a reçu.
- **Lever le SOS demande du réseau.** Sans réseau, l'app affiche « Impossible de lever le SOS
  pour l'instant. Réessayez quand le réseau revient. » Le SOS reste ouvert.
- **Je pars seul en zone blanche.** La [Sortie en solo](/securite/partir-en-solo) prévient la
  coordination à l'échéance du Check-in, sans que le téléphone ait à envoyer quoi que ce soit.

## Limites et problèmes fréquents

- **Le bouton n'apparaît pas.** Le SOS est désactivé pour l'Opération, l'Opération n'est pas
  « Ouverte », ou aucun moyen ne vous est affecté. Le bouton revient dès qu'un moyen vous est
  affecté.
- **L'écran affiche « SOS non envoyé ».** Le bouton a été relâché avant 3 secondes. Recommencez
  et maintenez jusqu'à la vibration.
- **Le panneau reste rouge.** La coordination n'a encore rien reçu. **« Envoi en Wi-Fi, essai 3 »**
  dit que le SOS est en route, et à quel essai.
- **Mon Moyen était en Pause.** Le SOS met fin à la Pause. Le suivi de position reprend tout de
  suite, même hors réseau, et continue après la levée.
- **J'avais demandé une Pause sans réseau, avant le SOS.** Elle n'est pas envoyée après lui.
- **Le SOS reste ouvert.** Un SOS ne se ferme jamais tout seul. Il est levé par la personne qui
  l'a envoyé, par un Responsable d'alerte ou par un Admin ou Éditeur.
