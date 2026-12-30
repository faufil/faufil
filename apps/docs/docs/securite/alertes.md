---
title: Alertes et responsables
sidebar_label: Alertes
sidebar_position: 3
app: true
icon: bell-ring
description: Qui est prévenu, dans quel ordre, et quoi faire.
gestes: true
hide_table_of_contents: true
share_description: "Ce qui ouvre une alerte, qui est prévenu et comment la prendre en charge."
---

# Alertes et responsables

## À quoi ça sert

Une Alerte signale qu'un Moyen a peut-être besoin d'aide. Elle prévient d'abord les Responsables
d'alerte de l'Opération, puis tous les Admin et Éditeurs si personne ne la prend en charge.

:::reperes[Quatre causes]

- **SOS** Un équipier demande de l'aide. C'est une détresse. Voir la page [SOS](/securite/sos).
- **Check-in manqué** Pendant une [Sortie en solo](/securite/partir-en-solo), aucun Check-in
  n'est arrivé à l'échéance, délai de grâce compris. C'est un doute, à vérifier.
- **Perte de signal** Pendant une Sortie en solo, aucune position n'est arrivée depuis le délai
  réglé (30 minutes par défaut). C'est aussi un doute.
- **Batterie faible** Pendant une Sortie en solo, la batterie passe sous le seuil réglé (20 % par
  défaut). C'est une information.

:::

Le SOS vient du téléphone. Les autres causes sont détectées par le serveur, qui vérifie les
échéances une fois par minute.

Une Alerte est ouverte, puis prise en charge, puis close. Chaque étape est écrite dans le
Journal.

## Activer

Dans **Paramètres › SOS et solo** :

- un Admin ou un Éditeur choisit les **Responsables d'alerte**, en tête de page : un ou
  plusieurs membres de l'Opération, Admin, Éditeur ou Membre. Un Observateur ne peut pas être
  désigné ;
- un Admin règle **Signaler une batterie sous**, 20 % par défaut, dans sa propre carte.

Chaque réglage s'enregistre seul. **Enregistré** s'affiche à côté du champ quand le serveur l'a
pris en compte.

Une valeur hors limites reste dans le champ, avec la raison dessous, par exemple
« Entre 1 et 1 440 min. », et rien n'est envoyé.

Si l'enregistrement échoue, la raison s'écrit au
même endroit et l'interrupteur revient à sa vraie valeur.

Le bouton SOS est activé par défaut. Il n'apparaît que pour un équipier affecté à un moyen, voir
[SOS](/securite/sos#envoyer-un-sos).

Les causes Check-in manqué, Perte de signal et Batterie faible n'existent que si la Sortie en
solo est activée et qu'une Sortie est en cours. Leurs réglages sont décrits sur la page
[Partir en solo](/securite/partir-en-solo#activer).

La détection d'immobilité n'est pas encore disponible : aucune Alerte « Immobilité » ne s'ouvre.

### Qui est prévenu

1. À l'ouverture, les Responsables d'alerte sont prévenus par e-mail et par une notification de
   l'App Terrain, voir [Notifications](#notifications).
2. Sans prise en charge au bout de **10 minutes**, l'Alerte escalade : tous les Admin et
   Éditeurs de l'Opération sont prévenus, en plus des Responsables.
3. Sans Responsable désigné, les Admin et Éditeurs sont prévenus dès l'ouverture.

Une Batterie faible n'escalade jamais. Les e-mails disent la cause et l'Opération, jamais la
position : elle se lit dans l'application.

## Côté coordination

### :icone[triangle-alert] Lire une Alerte {#lire-une-alerte}

Elle s'affiche sous l'en-tête de l'Opération, au-dessus de tous les onglets, tant qu'elle n'est
pas close.

:::reperes

- **Rouge plein** SOS.
- **Fond orange clair** Check-in manqué et Perte de signal.
- **Fond neutre** Batterie faible.

:::

[Un Check-in manqué dans le bandeau de l'App Coordination, et sa pastille sur la carte du Moyen](/img/captures/fr/coordination/check-in-manque.webp)

**Exemple.** « Check-in manqué · Patrouille col des Caux », depuis moins d'une minute, pas encore
prise en charge.

:::details

L'Alerte apparaît sans recharger la page. Elle indique la cause, le Moyen, depuis quand, qui l'a
prise en charge, et la dernière position connue. Un clic sur la position centre la carte dessus.

Dans **Pilotage**, la carte d'un Moyen en Alerte change d'aspect : voir
[la carte d'un moyen](/equipe/moyens-et-equipes#la-carte-dun-moyen).

:::

### :icone[hand] Traiter une Alerte {#traiter-une-alerte}

Prendre en charge arrête l'escalade, lever ferme l'Alerte pour tout le monde.

1. Cliquez sur **Prendre en charge**.
2. Au besoin, choisissez un Moyen dans **Dépêcher un Moyen** : il part rejoindre celui en alerte.
   Le plus proche est en tête.
3. Quand tout va bien, cliquez sur **Lever**, puis confirmez.

[Un Check-in manqué ouvre une Alerte, elle est prise en charge, puis la personne répond](/videos/app-coordination/check-in-manque.mp4 "14 secondes, sans son.")

**Exemple.** Claire Vernet prend en charge le Check-in manqué de Patrouille col des Caux. Mila
Jourdan répond, et l'Alerte se ferme d'elle-même.

:::details

Lever ferme l'Alerte pour tout le monde, y compris sur le téléphone concerné.

**Dépêcher un Moyen** donne le statut de chaque Moyen et sa distance à vol d'oiseau. Un Moyen
Indisponible, Hors service ou sans position récente est à la fin de la liste.

Sur l'App Coordination, les Admin, les Éditeurs et les Responsables d'alerte voient les Alertes,
les prennent en charge et les lèvent. Un Responsable qui est Membre ne dépêche pas de Moyen : seuls
les Admin et Éditeurs le font.

#### Fermeture automatique {#fermeture-automatique}

Une Alerte de doute se ferme d'elle-même quand des nouvelles arrivent :

- un Check-in ferme un Check-in manqué et une Perte de signal ;
- une position reçue ferme une Perte de signal ;
- une batterie rechargée à plus de 5 points au-dessus du seuil ferme une Batterie faible ;
- terminer la Sortie en solo ferme toutes ses Alertes de doute.

L'Alerte close indique la raison : « des nouvelles sont arrivées », « batterie rechargée » ou
« Sortie en solo terminée ».

Une Alerte Check-in manqué ou Perte de signal levée à la main ne se rouvre pas pour le même
silence. Elle se rouvre seulement si des nouvelles arrivent, puis que le silence reprend. Une
Batterie faible levée à la main ne revient pas avant la fin de la Sortie.

Un SOS ne se ferme jamais tout seul. Il est levé par la personne qui l'a envoyé, par un
Responsable d'alerte, ou par un Admin ou Éditeur.

:::

### :icone[list] Retrouver toutes les Alertes {#retrouver-toutes-les-alertes}

Le bouton **Alertes** de l'en-tête de l'Opération les liste, ouvertes puis closes.

1. Cliquez sur **Alertes**, en haut à droite.
2. Cliquez sur une Alerte ouverte : la carte se centre sur le Moyen.
3. Pour l'historique, cliquez sur **Voir dans le Journal**.

[La liste des Alertes : un Check-in manqué ouvert sur Patrouille col des Caux](/img/captures/fr/coordination/liste-des-alertes.webp)

**Exemple.** **Alertes 1** : un Check-in manqué ouvert, aucune Alerte close.

:::details

Le bouton apparaît dès la première Alerte. Il compte les Alertes ouvertes. **Voir dans le
Journal** ouvre l'entrée correspondante.

:::

### :icone[smartphone] Sur un téléphone {#sur-un-téléphone}

Sous 768 pixels de large, une seule Alerte s'affiche sous l'en-tête, sur tous les onglets :
d'abord celles qui ne sont pas prises en charge, la plus grave en tête. **+ 2 autres** ouvre la
liste des Alertes.

- **Prendre en charge** et **Lever** font la même chose que sur un ordinateur.
- **Voir** revient à Pilotage depuis Messages, Journal, Fichiers ou Plus, et centre la carte sur
  le Moyen.
- Une Alerte prise en charge tient sur une ligne : le Moyen, la cause et qui s'en charge.

[Sur un téléphone, un Check-in manqué de Patrouille col des Caux sous l'en-tête de l'Opération](/img/captures/fr/coordination/alerte-sur-telephone.webp)

**Exemple.** Claire Vernet voit sur son téléphone le Check-in manqué de Patrouille col des Caux,
et touche **Prendre en charge**.

Le bouton **Alertes** de l'en-tête affiche le nombre d'Alertes ouvertes et ouvre la liste
complète, closes comprises. **Dépêcher un Moyen** se trouve sous chaque Alerte ouverte de cette
liste, et dans la fiche du Moyen.

## Côté terrain

### :icone[bell-ring] Traiter une Alerte depuis le téléphone {#traiter-une-alerte-depuis-le-téléphone}

Les Responsables d'alerte, les Admin et les Éditeurs ont un onglet **Alertes** en bas de l'écran.

1. Touchez l'onglet **Alertes**.
2. Sur la carte d'un SOS, touchez **Prendre en charge**, ou **Carte** pour sa dernière position.
3. Touchez la carte pour ouvrir sa fiche, puis **Lever l'alerte** quand tout va bien, et
   confirmez.

[L'onglet Alertes : un SOS en cours, avec Prendre en charge et Carte, un Check-in manqué pris en charge, puis les Sorties en solo avec l'heure de leur Check-in](/img/captures/fr/terrain/onglet-alertes.webp)

**Exemple.** Olivier Tessier, Responsable, prend en charge le Check-in manqué de Patrouille col
des Caux depuis son téléphone.

:::details

Un badge compte les Alertes en cours. L'onglet ne dépend pas d'une affectation : un Responsable
sans Moyen le voit aussi.

L'onglet liste les Alertes **En cours**, puis les **Sorties en solo**, puis les Alertes
**Terminées récemment** :

- un **SOS** est une carte rouge : la personne, son Moyen, depuis quand et la distance à vol
  d'oiseau depuis votre téléphone (« à 1,2 km de vous »). Sans votre position ou sans celle de
  l'Alerte, aucune distance n'est affichée ;
- un **Check-in manqué** ou une **Perte de signal** est une carte ambre, avec **Prendre en
  charge** tant qu'elle est ouverte ;
- une **Batterie faible** est une carte neutre, sans bouton ;
- une fois l'Alerte prise en charge, « Prise en charge par » et le nom remplacent le bouton. Un
  SOS pris en charge reste rouge.

Les SOS viennent en premier, puis les alertes de doute, puis les informations. Dans chaque
groupe, les Alertes ouvertes passent avant celles prises en charge, puis la plus récente
d'abord. **Terminées récemment** dit la cause, le Moyen et la raison de la fin.

**Sorties en solo** liste les Sorties en cours de l'Opération, l'échéance la plus proche
d'abord : la personne, son Moyen et l'heure du prochain Check-in (« Check-in 18:45 »). Pendant
une absence de réseau annoncée, « Sans réseau jusqu'à 19:30 » remplace le Moyen. Une fois
l'échéance passée, la ligne écrit « Check-in attendu » en ambre. Touchez une ligne pour voir le
Moyen sur la carte ; sans position connue, la ligne ne s'ouvre pas. Sans Sortie en cours, la
section n'apparaît pas. Les Admin, les Éditeurs et les Responsables d'alerte la voient ; les
autres membres, non.

Un SOS qui arrive pendant que vous lisez une fiche ne la ferme pas : « SOS · » et le nom de la
personne s'affichent au-dessus, avec **Voir**. Si vous étiez sur un autre onglet, revenir sur
**Alertes** montre la liste, le SOS en premier. Une autre Alerte ne change rien à l'écran.

Sans Alerte en cours, l'onglet écrit « Aucune alerte en cours » et dit si le téléphone sonnera :

- « Ce téléphone sonne même en silencieux. » quand les notifications et la sonnerie sont
  autorisées ;
- sinon, une carte ambre « Une alerte peut rester muette », avec **Autoriser la sonnerie** quand
  le téléphone permet de l'autoriser. Sur iPhone, il n'y a pas encore de bouton.

La fiche d'une Alerte donne son état (pas encore prise en charge, prise en charge par vous ou
par quelqu'un d'autre, ou close et pourquoi), la distance, l'heure et les coordonnées de la
dernière position, avec **Carte**, et la batterie au dernier relevé quand elle est connue. Les
boutons sont fixés en bas de l'écran : **Lever** et **Prendre en charge**, puis **Lever
l'alerte** seul une fois l'Alerte prise en charge. Une Alerte close n'a plus de bouton.

**Prendre en charge** arrête l'escalade vers les autres. **Lever l'alerte** la ferme pour tout le
monde, après confirmation.

#### Notifications {#notifications}

L'App Terrain vérifie les Alertes toutes les 15 secondes, y compris en arrière-plan, sur le
téléphone d'un Responsable d'alerte, d'un Admin ou d'un Éditeur. Une notification s'affiche à
l'ouverture d'une Alerte, puis une seconde fois à l'escalade. Elle dit la cause et la personne,
par exemple « SOS · Marion Peyre ». Pour un SOS, elle dit aussi le Moyen et la distance qui vous
en sépare, à vol d'oiseau. Elle ne donne jamais de coordonnées. Toucher la notification ouvre
l'onglet **Alertes**.

Une Alerte n'a qu'une notification. L'escalade, la prise en charge et la fin la remplacent au lieu
de s'ajouter. L'escalade sonne. La prise en charge et la fin s'affichent sans son : « SOS pris en
charge », « SOS terminé », ou pour une autre cause « Alerte prise en charge » avec la cause. Quand
vous prenez en charge ou levez l'Alerte depuis votre téléphone, sa sonnerie s'arrête et vous ne
recevez pas de notification de votre propre geste.

Un SOS sonne une seconde fois 2 minutes après son ouverture si personne ne l'a pris en charge. Le
téléphone programme cette reprise lui-même : elle sonne aussi app fermée et sans réseau, et
s'annule dès que le téléphone apprend la prise en charge ou la fin. Deux limites :

- Un téléphone sans réseau peut sonner pour un SOS déjà pris en charge.
- Sur iPhone, la reprise n'existe que si l'app tourne. App fermée, le SOS sonne une seule fois.

L'escalade à 10 minutes, décidée par le serveur, ne change pas.

Sauf sur une instance auto-hébergée, le serveur envoie aussi la notification : sur Android par
Firebase Cloud Messaging, le service de Google, et sur iPhone par celui d'Apple. Elle arrive même
quand l'app est fermée, et ne s'affiche qu'une fois si l'app l'a déjà affichée. Sur Android, il
faut un téléphone avec les services Google. Google et Apple ne reçoivent que le type d'événement,
jamais le nom ni la position : le téléphone demande ensuite la personne et la distance au serveur
Faufil, avec votre session ([Notifications envoyées par le serveur](/app-terrain/notifications#notifications-envoyées-par-le-serveur)).

- **SOS** : sur Android, une alarme de 30 secondes sur le volume des alarmes, même en mode
  silencieux. Elle s'arrête plus tôt si vous écartez la notification.
- **Check-in manqué, Perte de signal** : trois coups, sur le même volume, même en mode silencieux.
- **En « Ne pas déranger »** : ces deux notifications sonnent si vous avez accordé l'accès dans le
  réglage **Notifications urgentes** de l'onglet **Plus**.
- **Batterie faible** : une notification sans son, dans le canal Informations.
- **Sur iPhone** : SOS, Check-in manqué et Perte de signal passent le mode Concentration, avec
  leur son, mais restent muets en mode silencieux. Batterie faible s'affiche sans son.

La notification d'une Alerte ouverte porte deux boutons, sauf pour une batterie faible
([Les boutons des notifications](/app-terrain/notifications#boutons-des-notifications)) :

- **Prendre en charge** ouvre l'app, après le déverrouillage du téléphone, prend l'Alerte en
  charge et affiche sa fiche.
- **Carte** ouvre la **Carte** sur le Moyen de l'Alerte.
- Sans réseau, l'app dit « Action impossible pour l'instant. Réessayez quand le réseau revient. »
  et la notification du SOS reste.
- Si quelqu'un d'autre l'a prise en charge entre-temps, ou si elle est close, l'app le dit.

Rien ne s'affiche pour une Alerte déjà prise en charge, pour celle que vous avez déclenchée
vous-même, ni quand l'onglet **Alertes** est ouvert. Voir
[Ce qui fait sonner le téléphone](/app-terrain/notifications#ce-qui-fait-sonner-le-téléphone).

:::

## Sans réseau

- **« Action impossible pour l'instant. Réessayez quand le réseau revient. »** Prendre en charge
  et lever une Alerte demandent du réseau. Rien n'est perdu.
- **« Pas de nouvelles du serveur ».** L'onglet Alertes ne se met plus à jour. Il garde les
  Alertes déjà connues et donne l'heure de la dernière mise à jour.
- **La personne en Sortie en solo n'a pas de réseau.** Les Alertes Check-in manqué et Perte de
  signal sont ouvertes par le serveur, sans rien attendre de son téléphone.

## Limites et problèmes fréquents

- **Aucun Responsable n'est prévenu.** Vérifiez qu'au moins un Responsable d'alerte est
  désigné. Sinon, les Admin et Éditeurs reçoivent toutes les Alertes.
- **Rien ne sonne quand l'app est fermée.**
  :pastille[Auto-hébergement]{#sur-une-instance-auto-hébergée-rien-ne-sonne-quand-lapp-est-fermée}
  Si le système a arrêté l'app, l'Alerte n'apparaît qu'à sa réouverture. C'est aussi le cas sur un téléphone
  Android sans les services Google. L'e-mail reste le recours.
- **Un Responsable qui ne partage pas sa position est plus exposé.** Le système arrête plus
  souvent l'app : sans notification du serveur, l'Alerte peut n'apparaître qu'à la réouverture.
- **Pas d'Alerte de Batterie faible ni de Perte de signal hors Sortie en solo.** Ces causes ne
  sont surveillées que pendant une Sortie.
- **Pas encore d'Alerte « Immobilité ».** Un téléphone qui ne bouge plus n'ouvre aucune Alerte :
  seuls les Check-in et la Perte de signal préviennent la coordination.
- **La Perte de signal est suspendue pendant une Pause.** Elle l'est aussi pendant une absence de
  réseau annoncée.
- **Une notification n'est pas garantie.** Le Journal et l'App Coordination restent la
  référence.
- **Faufil ne contacte pas les secours.** L'Alerte prévient les personnes désignées dans
  l'Opération.
