---
title: Statuts et pause
sidebar_position: 3
app: true
icon: circle-pause
description: Disponible, en route, indisponible.
pastilles: [App Terrain, App Coordination, Part au retour du réseau]
gestes: true
hide_table_of_contents: true
share_description: "Les cinq statuts d'un moyen, et comment mettre le suivi de sa position en pause."
---

# Statuts et pause

## À quoi ça sert

Le **statut** dit où en est un Moyen. La coordination le voit sur la carte et dans **Pilotage**,
à la couleur du statut. Il y a toujours cinq statuts.

:::reperes

- **Disponible** Libre, peut recevoir une mission.
- **En route** A une destination et s'y rend.
- **Actif** Arrivé, en action.
- **Indisponible** En Pause. La position est coupée.
- **Hors service** Le Moyen est inutilisable, à remplacer.

:::

Trois statuts suivent la mission tout seuls. La mission ne touche jamais Indisponible ni Hors
service : seul un SOS repasse un Moyen Indisponible à Disponible.

La **Pause**, c'est le statut Indisponible. Pendant une Pause, le téléphone arrête de capter
votre position, et le serveur n'en enregistre ni n'en diffuse aucune.

## Activer

Rien à activer. Une Organisation peut renommer et recolorer ses statuts, dans le menu de
l'Organisation, page **Statuts des moyens**. Un Admin ou un Éditeur de l'Organisation peut le
faire.

Le crayon d'une ligne ouvre **Libellé** et **Couleur**, et **Réinitialiser au défaut** revient au
nom et à la couleur d'origine. On n'ajoute ni ne retire de statut.

Ces réglages sont copiés dans chaque nouvelle Opération. Ils ne changent pas une Opération déjà
créée, et ne se modifient pas depuis une Opération.

## Côté coordination

### :icone[circle-dot] Changer le statut d'un Moyen {#changer-le-statut-dun-moyen}

Pour mettre un Moyen en Pause, le remettre Disponible ou le signaler Hors service.

1. Dans **Pilotage**, ouvrez le menu **…** du Moyen.
2. Pointez **Statut**, puis cliquez sur un des cinq statuts.

[Le menu d'un Moyen ouvert sur Statut : Disponible coché, puis En route, Actif, Indisponible et Hors service](/img/captures/fr/coordination/changer-de-statut.webp)

**Exemple.** Patrouille Romeyer rentre au poste : passez-la **Indisponible**.

:::details

Le formulaire **Modifier** du Moyen a le même champ. Le changement est noté au Journal, et
l'équipage en est prévenu. Le téléphone suit dès qu'il reçoit le changement.

:::

### :icone[wand-sparkles] Laisser la mission changer le statut {#les-changements-automatiques}

En route, Actif et Disponible suivent la mission sans geste de votre part.

:::reperes

- **En route** Le Moyen est envoyé vers une destination.
- **Actif** Il arrive à moins de 50 m de la destination, ou l'équipage touche **Je suis
  arrivé**.
- **Disponible** La destination est annulée avant l'arrivée, par **Annuler la destination** ou
  par l'équipage.

:::

[4x4 Die En route vers Citerne de Sallières, et le menu du Moyen avec Annuler la destination](/img/captures/fr/coordination/depeche-en-cours.webp)

**Exemple.** 4x4 Die est envoyé vers Citerne de Sallières : il passe **En route**, puis
**Actif** à moins de 50 m.

:::details

Rien ne repasse un Moyen Actif à Disponible tout seul : c'est un geste à la main. La mission ne
change jamais un Moyen Indisponible ou Hors service. Seule exception : un SOS repasse un Moyen
Indisponible à Disponible.

:::

### :icone[circle-pause] Reconnaître une Pause {#reconnaître-une-pause}

Un Moyen en Pause garde sur la carte sa dernière position, à la couleur du statut Indisponible.

[Dans Pilotage, VTT de liaison Indisponible, avec le liseré gris et Vu il y a 15 s](/img/captures/fr/coordination/moyen-en-pause.webp)

**Exemple.** VTT de liaison est **Indisponible** : sa ligne est grise et affiche **Vu il y a…**.

:::details

Sa carte dans **Pilotage** affiche **Vu il y a…**, en gris.

La **Répartition** du routage écarte les Moyens Indisponibles et Hors service. Un envoi direct
vers un POI n'est pas refusé, mais le Moyen reste Indisponible et ne bouge pas.

Un Moyen Hors service reste visible, et sa position continue d'arriver. Le passer Hors service
libère les points de sa tournée.

:::

## Côté terrain

### :icone[circle-dot] Changer de statut {#changer-de-statut}

Le tiroir **Votre statut** liste les cinq statuts, avec leur sens.

1. Dans l'onglet **Moi**, sous votre moyen, touchez **Changer**.
2. Touchez le statut que vous voulez.

[Le tiroir Votre statut : Disponible choisi, En route verrouillé, Actif, Indisponible et Hors service proposés](/img/captures/fr/terrain/changer-de-statut.webp)

**Exemple.** Arrivé au Pas de Bret, Gaël Morin touche **Changer**, puis **Actif**.

:::details

Ce que le tiroir propose dépend de votre statut actuel. Les statuts qui suivent la mission et ne
sont pas proposés sont verrouillés, avec la mention **Change automatiquement avec la mission**.
Indisponible et Hors service se choisissent toujours, sauf celui où vous êtes déjà.

- **Disponible** : Actif est proposé, En route est verrouillé.
- **En route** : Actif est proposé, Disponible est verrouillé.
- **Actif** : Disponible est proposé, En route est verrouillé.
- **Indisponible** ou **Hors service** : seul Disponible est proposé, En route et Actif sont
  verrouillés.

**En route** ne se choisit jamais à la main : il vient de l'envoi vers une destination.

**Hors service** demande une confirmation, **Marquer hors service ?**. Pour en sortir, touchez
**Remettre disponible**.

:::

### :icone[circle-pause] Se mettre en Pause {#se-mettre-en-pause}

Le téléphone arrête de capter votre position, pas seulement de l'envoyer.

1. Dans le tiroir **Votre statut**, touchez **Indisponible**. Ou, dans l'onglet **Plus**,
   touchez **Mettre le suivi en pause**.
2. Pour reprendre, touchez **Reprendre**.

[Dans l'App Terrain, la liste des Moyens, le passage en pause, puis la reprise](/videos/app-terrain/equipe-et-statut.mp4 "24 secondes, sans son.")

**Exemple.** Nina Sabatier fait une pause repas : elle touche **Indisponible**, puis
**Reprendre** une heure plus tard.

:::details

Dès la mise en Pause :

- la notification de suivi disparaît : c'est le signe que la Pause a pris effet ;
- votre niveau de batterie n'est plus envoyé, car il part avec la position ;
- le bandeau **Moyen indisponible** reste affiché au-dessus des onglets, sauf sur **Moi**, où
  votre statut porte **Reprendre**.

[L'onglet Moi en Pause : le statut Indisponible et le bouton Reprendre](/img/captures/fr/terrain/pause.webp)

La Pause n'a pas de durée. Elle dure jusqu'à ce que vous touchiez **Reprendre**, ou que la
coordination vous remette Disponible. Vous repassez alors Disponible, et la position reprend dès
que le serveur a confirmé.

Pendant une Pause :

- les Messages continuent, dans les deux sens ;
- un **SOS** met fin à la Pause : votre Moyen repasse Disponible et le reste, voir
  [SOS](/securite/sos) ;
- une **Sortie en solo** continue : le Check-in reste dû, seule l'Alerte de perte de signal est
  suspendue, voir [Partir en solo](/securite/partir-en-solo) ;
- **Naviguer** vers le POI suivant de votre tournée est indisponible. Votre tournée est gardée
  et reprend après la Pause.

#### Sortir de l'opération {#sortir-de-lopération}

Dans l'onglet **Plus**, **Sortir de l'Opération** arrête le suivi de position et vous ramène à la
liste des Opérations. Votre Moyen passe Indisponible. Vous restez dans l'Opération et à bord de
votre Moyen : vous pourrez y revenir.

:::

## Sans réseau

- **Mon changement de statut n'est pas parti.** Il est mis en attente et part au retour du
  réseau. L'app affiche **« Sera envoyé au retour du réseau »**.
- **La Pause marche-t-elle sans réseau ?** Oui : elle coupe la position tout de suite, même sans
  réseau.
- **J'ai touché Reprendre, mais la position ne repart pas.** Elle ne reprend qu'une fois le
  serveur joint. Sans réseau, la position reste coupée jusque-là.
- **Je suis sorti de l'opération sans réseau.** Le suivi s'arrête sur le téléphone, mais le
  passage en Indisponible peut ne pas arriver au serveur.

Voir aussi [Hors ligne](/carte/hors-ligne).

## Limites et problèmes fréquents

- **Les positions captées pendant une Pause ne sont jamais enregistrées.** Celles qui arrivent
  plus tard sont écartées aussi.
- **La Pause ne rend pas invisible.** Le Moyen reste sur la carte, à sa dernière position. Il
  n'existe pas de réglage pour masquer sa position sans se mettre en Pause.
- **« File d'attente pleine ».** Le téléphone garde 200 gestes en attente au plus. Refaites le
  changement au retour du réseau.
