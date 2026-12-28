---
title: Partir en solo
sidebar_position: 2
app: true
icon: footprints
description: Le téléphone demande des nouvelles à intervalle régulier.
gestes: true
hide_table_of_contents: true
share_description: "Partir seul en confirmant régulièrement que tout va bien. Une alerte s'ouvre si la confirmation manque."
---

# Partir en solo

## À quoi ça sert

La Sortie en solo protège une personne qui part seule, même en zone blanche. Elle confirme à
intervalle régulier que tout va bien : c'est le Check-in.

Si aucun Check-in n'arrive à
l'échéance, le serveur ouvre une Alerte, que les Responsables d'alerte reçoivent.

:::danger
En zone blanche, l'Alerte part à l'échéance du Check-in, pas au moment de l'accident.
:::

Le serveur ouvre l'Alerte quand le Check-in manque, sans rien attendre du téléphone. Choisissez un
rythme de Check-in adapté au risque.

La Sortie en solo s'ajoute à votre procédure de secours habituelle. Pour demander de l'aide tout
de suite, utilisez le [SOS](/securite/sos).

## Activer

Dans **Paramètres › SOS et solo**, un Admin active la **Sortie en solo**. Elle est
désactivée par défaut.

Une fois activée, les trois étapes d'un Check-in manqué s'affichent avec
les délais réglés : Check-in demandé, Rappel pendant le délai de grâce, puis Alerte. Dessous,
trois réglages apparaissent :

:::reperes

- **Check-in toutes les** Le délai entre deux Check-in, 60 minutes par défaut.
- **Délai de grâce** Le temps laissé après l'échéance avant l'Alerte, 5 minutes par défaut.
- **Alerte sans position depuis** La durée sans position reçue avant une Alerte, 30 minutes par défaut.

:::

Chaque changement de ces réglages est écrit dans le Journal.

Ces valeurs sont copiées sur chaque Sortie à son démarrage. Les changer ensuite ne modifie pas
une Sortie déjà en cours.

Tant que l'Opération n'est pas « Ouverte », le bouton **Partir en solo** n'apparaît pas dans
l'App Terrain.

## Côté coordination

### :icone[play] Démarrer une Sortie pour un Moyen {#démarrer-une-sortie-pour-un-moyen}

Pour une personne qui part sans avoir lancé la Sortie elle-même.

1. Dans **Pilotage**, ouvrez le menu **…** du Moyen.
2. Choisissez **Démarrer une Sortie en solo**.
3. Donnez la durée prévue en minutes, puis validez.

[Une Sortie en solo est lancée pour un Moyen depuis son menu](/videos/app-coordination/sortie-en-solo.mp4 "12 secondes, sans son.")

**Exemple.** Mila Jourdan part seule vers le Col des Caux. Claire Vernet démarre une Sortie de
120 minutes pour Patrouille col des Caux.

:::details

Ce geste est réservé aux Admin et Éditeurs. Le Moyen doit avoir un équipier affecté : c'est lui
qui répond aux Check-in.

**Terminer la Sortie en solo**, dans le même menu, y met fin. Le téléphone de l'équipier suit en
quelques secondes. Clôturer l'Opération termine aussi les Sorties en cours : la fenêtre de clôture
les nomme avant.

Le démarrage, chaque Check-in, une absence de réseau annoncée, une prolongation et la fin de la
Sortie sont écrits dans le Journal.

:::

### :icone[timer] Suivre le Check-in {#suivre-le-check-in}

Dans **Pilotage**, un repère sur la carte du Moyen donne le temps restant avant le prochain
Check-in.

:::reperes

- **« 12 min »** Le temps restant avant le Check-in.
- **« retard 3 min », en ambre** Le délai de grâce est en cours.
- **Pastille rouge** Une Alerte « Check-in manqué » ou « Signal perdu » est ouverte.

:::

[Patrouille col des Caux en Check-in manqué : une pastille rouge sur sa carte, le bandeau d'Alerte en haut](/img/captures/fr/coordination/check-in-manque.webp)

**Exemple.** Patrouille col des Caux passe à « retard 3 min » : la coordination regarde sa
dernière position.

:::details

Pendant une absence de réseau annoncée, le repère donne l'heure de fin de cette absence.
L'infobulle donne l'heure exacte du Check-in, le délai de grâce, le rythme et la fin prévue.

Quand une Alerte « Check-in manqué » ou « Signal perdu » s'ouvre, la pastille rouge prend la place
du repère. Le traitement de l'Alerte est décrit sur la page
[Alertes et responsables](/securite/alertes).

Les Responsables d'alerte voient aussi les Sorties en cours, avec l'heure du prochain Check-in,
dans l'onglet **Alertes** de l'App Terrain, même sans Moyen.

:::

## Côté terrain

### :icone[footprints] Partir {#partir}

Avant de partir seul, tant que vous avez du réseau.

1. Touchez **Partir en solo**, sur la carte.
2. Choisissez la **Durée prévue**, le rythme (**Check-in toutes les**) et le **Délai de grâce**.
3. Touchez **Partir**. Le bouton indique l'heure de fin prévue.

[Réglage d'une Sortie en solo de 4 heures, puis départ](/videos/app-terrain/partir-en-solo.mp4 "15 secondes, sans son.")

**Exemple.** Mila Jourdan part 4 heures vers le Col des Caux, avec un Check-in toutes les 60
minutes.

:::details

Le rythme et le délai sont pré-remplis avec les réglages de l'Opération.

[La feuille « Partir en solo » de l'App Terrain](/img/captures/fr/terrain/partir-en-solo.webp "© IGN")

Il faut du réseau pour partir. Sans réseau, l'écran affiche « Impossible de démarrer la Sortie
pour l'instant » : réessayez avant de quitter la zone couverte. Si le serveur refuse le départ,
l'écran affiche « Impossible de démarrer la Sortie. », ou « Aucun Moyen affecté. » quand vous
n'avez pas de moyen.

Le bouton **Partir en solo** n'apparaît que si un moyen vous est affecté. Une Sortie déjà en
cours continue si votre moyen vous est retiré.

Pendant la Sortie, une carte au-dessus des onglets indique l'heure du prochain Check-in. Elle
porte le bouton **Tout va bien** et un menu **⋯**.

[La Carte pendant une Sortie en solo : « Check-in à 14:46, dans 18 min », Tout va bien et ⋯](/img/captures/fr/terrain/sortie-en-solo.webp "© IGN")

#### Pendant une Pause {#pendant-une-pause}

Les Check-in continuent pendant une Pause : une Pause oubliée ne coupe pas la protection. La
perte de signal, elle, est suspendue, puisque la Pause coupe l'envoi des positions.

#### Batterie {#batterie}

Pendant une Sortie en solo, le téléphone envoie sa position au moins une fois par minute, même
quand vous ne bougez pas, pour que la coordination ne reçoive pas de fausse Alerte « Signal
perdu ». La Sortie consomme donc plus de batterie : partez avec un téléphone chargé. À la fin de
la Sortie, le suivi reprend son rythme habituel.

:::

### :icone[circle-check] Répondre au Check-in {#répondre-au-check-in}

À chaque échéance, le téléphone demande **« Tout va bien ? »**, même sans réseau et application
fermée.

1. Touchez **Tout va bien**, sur la notification ou sur la carte orange **« Check-in demandé »**.

[La demande « Tout va bien ? » arrive, la personne répond](/videos/app-terrain/check-in.mp4 "15 secondes, sans son.")

**Exemple.** À 14:46, Mila Jourdan touche **Tout va bien** sur la carte orange.

:::details

À la fin prévue, la question devient **« Sortie terminée ? »**. Touchez **Terminer** pour mettre
fin à la Sortie, ou **Continuer** pour la garder : **Continuer** compte comme un Check-in. La fin
prévue est une échéance comme les autres : sans réponse, une Alerte s'ouvre aussi.

[Un Check-in demandé sur la carte de l'App Terrain](/img/captures/fr/terrain/check-in.webp "© IGN")

#### Autorisations du téléphone {#autorisations-du-téléphone}

Pour que les rappels et l'alarme sonnent, autorisez les notifications.

Sur Android, autorisez aussi **Alarmes et rappels**. Sans cette autorisation, l'application
affiche **« Rappels pas garantis »** avec un bouton **Autoriser les alarmes**. La carte affiche
**« Rappels non programmés »** si le téléphone a refusé de les programmer.

#### Quand le téléphone ne bouge plus {#immobilité}

**La détection d'immobilité n'est pas encore disponible.** Le téléphone ne pose pas cette
question et aucune Alerte « Immobilité » ne s'ouvre : seuls les Check-in et la Perte de signal
vous protègent.

Quand elle le sera, le téléphone demandera « Tout va bien ? » s'il ne bouge plus du tout pendant
le délai réglé par l'Opération. Répondre **Tout va bien** comptera comme un Check-in. Sans
réponse au bout du délai de grâce, le serveur ouvrira une Alerte « Immobilité », que seul un
Check-in fermera.

:::

### :icone[alarm-clock] Arrêter l'alarme {#sans-réponse--lalarme}

Sans réponse au bout du délai de grâce, une alarme **« Check-in manqué »** sonne et vibre, même
écran verrouillé.

1. Touchez **Tout va bien** : l'alarme s'arrête et la coordination est prévenue.

[La notification urgente Check-in manqué, sur l'écran d'accueil d'un iPhone](/img/captures/fr/terrain/alarme-de-check-in.webp)

**Exemple.** Mila Jourdan n'a pas entendu le Check-in de 14:46. À 14:51, l'alarme sonne et Mila
touche **Tout va bien**.

:::details

L'alarme est programmée cinq fois, à une minute d'intervalle, puis le téléphone ne la relance
plus.

Au même moment, le serveur ouvre l'Alerte « Check-in manqué » de son côté. La carte de
l'application affiche **« Check-in en retard depuis… »**.

:::

### :icone[wifi-off] Annoncer une zone sans réseau {#annoncer-une-zone-sans-réseau}

Avant d'entrer dans une zone sans réseau, pour repousser l'échéance du Check-in.

1. Touchez le menu **⋯** de la carte de Sortie.
2. Touchez **Partir sans réseau**.
3. Choisissez une durée : 30 minutes, 1 h, 2 h ou 4 h, puis **Partir**.

[Une absence de réseau de 2 heures est annoncée](/videos/app-terrain/sans-reseau.mp4 "14 secondes, sans son.")

**Exemple.** Avant le Vallon sans réseau, Mila Jourdan annonce 2 h d'absence.

:::details

L'absence se compte à partir de maintenant : l'échéance du Check-in et la surveillance du signal
ne tombent pas avant sa fin. Cette annonce demande du réseau : faites-la avant de partir. Si la
durée choisie dépasse la fin prévue de la Sortie, la feuille le dit avant **Partir**.

[La feuille Partir sans réseau : quatre durées, 2 h choisie](/img/captures/fr/terrain/annoncer-hors-reseau.webp "© IGN")

Le prochain Check-in met fin à l'absence annoncée. Vous pouvez en annoncer une autre ensuite.

:::

### :icone[plus] Prolonger {#prolonger}

Quand vous avez besoin de plus de temps que prévu.

1. Touchez le menu **⋯** de la carte de Sortie.
2. Touchez **Prolonger**.
3. Choisissez une durée : 30 minutes, 1 h, 2 h ou 4 h, puis touchez **Prolonger**. Le bouton
   indique la nouvelle heure de fin.

[La feuille Prolonger la sortie : quatre durées, 1 h choisie, et la nouvelle heure de fin](/img/captures/fr/terrain/prolonger-la-sortie.webp "© IGN")

**Exemple.** Au Col des Caux à 15:30, Mila Jourdan a encore une heure de marche. Elle prolonge sa
Sortie de 1 h : la fin prévue passe de 16:00 à 17:00.

:::details

La durée s'ajoute à la fin prévue. Prolonger ne compte pas comme un Check-in : le prochain
Check-in ne tombe jamais plus tard qu'un Check-in normal. La coordination voit la
nouvelle fin dans **Pilotage** et la prolongation dans le Journal.

Un Admin ou un Éditeur peut aussi prolonger une Sortie. Une Sortie terminée ne se prolonge pas.

:::

### :icone[flag] Terminer {#terminer}

À votre retour, pour arrêter les Check-in.

1. Touchez le menu **⋯** de la carte de Sortie.
2. Touchez **Terminer la sortie**.
3. Touchez **Terminer** pour confirmer, ou **Continuer** pour garder la Sortie.

[Le menu de la Sortie en solo : Prolonger, Partir sans réseau et Terminer la sortie](/img/captures/fr/terrain/terminer-la-sortie.webp "© IGN")

**Exemple.** De retour à l'Abri de Valcroissant, Mila Jourdan termine sa Sortie.

:::details

Les rappels du téléphone sont annulés et les Alertes de doute de la Sortie sont closes.

Quand l'Opération est clôturée, la Sortie se termine avec elle : le téléphone affiche « Sortie
terminée : l'Opération est clôturée ».

:::

## Sans réseau

- **Sans réseau, le téléphone demande-t-il encore ?** Oui : il pose les questions et sonne
  l'alarme sans réseau. C'est le serveur qui tient l'échéance : il n'attend rien du téléphone pour
  ouvrir l'Alerte.
- **La carte affiche « Check-in en attente de réseau ».** Votre réponse est gardée. Elle part au
  retour du réseau, avec l'heure de la réponse. Arrivée après l'échéance, elle ferme l'Alerte
  « Check-in manqué ».
- **La carte affiche « Fin de la sortie en attente de réseau ».** Vous avez touché **Terminer la
  sortie** sans réseau. D'ici là, la coordination considère la Sortie en cours et peut recevoir
  une Alerte à l'échéance.
- **La carte affiche « Prolongation jusqu'à… en attente de réseau ».** Vous avez prolongé sans
  réseau. La prolongation part au retour du réseau. D'ici là, les rappels et la coordination
  gardent l'ancienne fin prévue.
- **La carte affiche « Prolongation refusée ».** La Sortie a été terminée, ou sa fin a changé
  entre-temps. Ouvrez le menu **⋯** pour voir la fin prévue, puis prolongez à nouveau si besoin.

## Limites et problèmes fréquents

- **Le bouton Partir en solo n'apparaît pas.** La Sortie en solo est désactivée pour
  l'Opération, l'Opération n'est pas « Ouverte », une Sortie est déjà en cours, ou aucun moyen
  ne vous est affecté.
- **L'alerte arrive tard.** En zone blanche, la coordination n'apprend rien avant l'échéance du
  Check-in et la fin du délai de grâce. Avec un Check-in toutes les 60 minutes, un accident peut
  rester inconnu plus d'une heure.
- **Sur iPhone, l'alarme est courte ou muette.** Chaque sonnerie dure 30 secondes au plus. Elle
  ne sonne pas en mode silencieux : Faufil ne dispose pas encore de l'autorisation d'Apple pour
  les alertes critiques.
- **Sur Android, les rappels arrivent en retard.** Il manque peut-être l'autorisation
  « Alarmes et rappels ». Accordez-la depuis le bouton **Autoriser les alarmes**.
- **La Batterie faible n'est surveillée que pendant une Sortie en solo.** Hors Sortie, elle
  n'ouvre aucune Alerte.
- **Un téléphone qui ne bouge plus ne prévient personne.** La détection d'immobilité n'est pas
  encore disponible. Voir [Quand le téléphone ne bouge plus](#immobilité).
- **Faufil ne contacte pas les secours.** L'Alerte prévient les personnes désignées dans
  l'Opération.
