---
title: Hors ligne
sidebar_position: 4
app: true
icon: wifi-off
description: Télécharger la carte avant de partir.
pastilles: [App Terrain, Marche sans réseau]
gestes: true
hide_table_of_contents: true
share_title: "Carte hors ligne"
share_description: "Télécharger la carte avant le départ, et savoir ce qui continue de marcher sans réseau."
---

# Hors ligne

## À quoi ça sert

:::cartes

- **La carte hors ligne** Le fond de carte de la zone couverte par l'Opération, gardé sur le
  téléphone. Sans elle, la carte de l'App Terrain reste grise sans réseau.
- **Les gestes en attente** Les positions sont gardées puis envoyées, et la plupart des gestes
  attendent le retour du réseau.
- **Les gestes refusés** Quelques gestes demandent le serveur. La liste est plus bas, dans
  [Sans réseau](#sans-réseau).

:::

## Activer

Sans zone couverte, rien ne peut être téléchargé. Un Admin la déclare dans **Paramètres › Zone
et itinéraires**, section **Périmètre** : voir
[Déclarer la zone couverte](#déclarer-la-zone-couverte).

Le Périmètre sert aussi au calcul des itinéraires. Il ne se modifie plus une fois l'Opération
clôturée.

## Côté coordination

### :icone[square-dashed] Déclarer la zone couverte {#déclarer-la-zone-couverte}

Le Périmètre est le rectangle que les téléphones téléchargent.

1. Ouvrez **Paramètres › Zone et itinéraires**.
2. Tirez un rectangle sur la carte, ou touchez **Proposer un cadre**.
3. Ajustez-le : faites glisser le cadre pour le déplacer, ou l'une de ses quatre poignées pour
   le redimensionner. Sa taille en km s'affiche dans un coin.
4. Touchez **Enregistrer**. **Annuler** revient au cadre enregistré.

[Le Périmètre sur la carte de Zone et itinéraires : un cadre vert de 14 × 11 km autour de Die, avec ses quatre poignées](/img/captures/fr/coordination/perimetre.webp)

**Exemple.** Pour « Veille du massif, Glandasse », un rectangle de Die à Aix-en-Diois.

:::details

**Proposer un cadre** dessine un rectangle autour des Moyens et des POI déjà placés, ou au milieu
de la carte s'il n'y en a aucun. Il n'est jamais enregistré sans vous.

**Coordonnées** ouvre les bornes Ouest, Sud, Est et Nord, en degrés, pour régler le cadre au
clavier. Une borne mal placée affiche la raison sous les champs, par exemple une borne Ouest à
l'est de la borne Est. Les coordonnées restent utilisables quand le fond de carte ne se charge
pas.

Rien ne s'applique avant **Enregistrer**. Quitter la page avec un cadre modifié demande une
confirmation. **Retirer** demande aussi une confirmation.

Le Périmètre ne bouge que si un Admin le modifie. Un Éditeur voit le cadre sans pouvoir le
changer. Modifier ou **Retirer** le Périmètre ne
touche pas aux cartes déjà téléchargées, mais l'App Terrain affiche **Périmètre modifié**.

Après une modification, prévenez le terrain pour qu'il les mette à jour avant de partir. Après
un retrait, il n'y a plus rien à mettre à jour : la carte déjà téléchargée reste lisible hors
réseau jusqu'à ce qu'on la supprime.

:::

### :icone[wifi-off] Suivre un téléphone sans réseau {#suivre-un-téléphone-sans-réseau}

Sa position ne se met plus à jour sur la carte, et **Vu il y a…** vieillit sur la carte du
Moyen.

[La liste des Moyens : VTT de liaison vu il y a 1 heure, en rouge](/img/captures/fr/coordination/dernier-contact.webp)

**Exemple.** VTT de liaison n'envoie plus rien depuis 1 heure : son **Vu il y a 1 h** passe au
rouge.

:::details

Le Moyen affiche **« Position reçue il y a… »**. Voir aussi
[Suivre le dernier contact](/equipe/moyens-et-equipes#suivre-le-dernier-contact).

Au retour du réseau, les positions gardées arrivent avec leur heure de capture, et les gestes
mis en attente arrivent dans l'ordre où ils ont été faits.

Un message envoyé au moins 2 minutes après avoir été écrit garde son heure d'écriture. Dans
l'App Coordination, il arrive en bas du fil avec la mention **« Écrit à 14:02 »**. Survolez
l'heure pour voir l'heure d'écriture et l'heure de réception.

Le Journal range le message à son heure d'écriture. Les exports du Journal donnent cette heure,
et le CSV ajoute l'heure de réception dans la colonne **Reçu à**.

:::

## Côté terrain

### :icone[download] Télécharger la carte {#préparer-le-téléphone-avant-une-zone-blanche}

Avant une zone blanche, avec du réseau, de préférence en Wi-Fi.

1. Sur la carte, touchez **Affichage de la carte**.
2. Choisissez **Rues**, **Sobre**, **Nuit** ou **Plan IGN**.
3. En bas de la feuille, sur **Carte hors ligne**, touchez **Voir la zone**. La carte montre la
   zone couverte dans un cadre vert et assombrit le reste.
4. Touchez **Télécharger**.
5. Attendez la fin : le pourcentage monte jusqu'à 100 %, avec la taille déjà téléchargée.

[Téléchargement de la carte de la zone pour un usage sans réseau](/videos/app-terrain/carte-hors-ligne.mp4 "23 secondes, sans son.")

**Exemple.** Au local de l'association, en Wi-Fi, la carte de l'Opération se télécharge avant
le départ.

:::details

[La feuille Affichage de la carte : les huit fonds, puis Carte hors ligne et Voir la zone](/img/captures/fr/terrain/affichage-de-la-carte.webp)

Les autres fonds ne s'emportent pas : avec l'un d'eux, la carte hors ligne affiche
**« Choisissez Rues, Sobre, Nuit ou Plan IGN. »**

La feuille **Carte hors ligne** donne le fond et la taille de la zone en km. Avec une position
connue, elle dit aussi si vous êtes dans la zone couverte, ou à combien de km. La carte reste
déplaçable. Fermer la feuille rend la vue d'avant, et un téléchargement en cours continue.
La flèche de retour ramène à **Affichage de la carte**.

Une fois prête, la zone porte **Téléchargée**, et la feuille donne sa taille en Mo et sa date.
La vignette de ce fond porte une flèche de téléchargement. La carte hors ligne garde son fond si
vous en choisissez un autre ensuite : sans réseau, la carte repasse sur ce fond.

Pour une grande zone, la feuille affiche **Téléchargement volumineux**, et le bouton devient
**Télécharger quand même**.

Sans Périmètre dans l'Opération, la carte hors ligne affiche **« Aucun périmètre déclaré »**.
Le téléphone garde une seule carte hors ligne par Opération.

#### Mettre à jour après un changement de Périmètre {#mettre-à-jour-après-un-changement-de-périmètre}

Quand la coordination a agrandi la zone couverte, la carte hors ligne affiche **Il manque une
partie**. Si elle l'a seulement réduite, elle affiche **Périmètre modifié**. Touchez **Voir la
zone** : le cadre vert montre ce que le téléphone a déjà, et la partie qui manque est hachurée.
Touchez **Mettre à jour** : la carte est téléchargée à nouveau, avec le même fond.

Si la coordination a retiré le Périmètre, ou l'a agrandi au-delà de la limite du Plan IGN, il
n'y a rien à mettre à jour. La feuille propose seulement **Supprimer**.

Si le réseau coupe pendant le téléchargement, la carte hors ligne affiche **Interrompue à
45 %**, par exemple. Touchez **Voir la zone**, puis **Réessayer** : le téléchargement reprend
où il s'était arrêté.

#### Supprimer la carte hors ligne {#supprimer-la-carte-hors-ligne}

Sur **Carte hors ligne**, touchez **Voir la zone**, puis **Supprimer**. À la question
**« Supprimer la carte hors ligne ? »**, touchez **Supprimer**, ou **Garder** pour revenir.

:::

### :icone[mountain] Emporter le Plan IGN {#plan-ign-pour-la-forêt-et-la-montagne}

Pour la forêt et la montagne : les courbes de niveau, les sentiers et les lieux-dits.

1. Dans **Affichage de la carte**, choisissez **Plan IGN**.
2. Sur **Carte hors ligne**, touchez **Voir la zone**, puis **Télécharger**.

[Le Plan IGN choisi dans Affichage de la carte, la carte hors ligne à 79 %](/img/captures/fr/terrain/plan-ign-hors-ligne.webp "© IGN")

**Exemple.** Le Plan IGN du massif se télécharge : 79 %, 18 Mo déjà sur le téléphone.

:::details

Hors réseau, **Plan IGN** reste lisible au zoom le plus fort, avec la mention de l'IGN et la
date du plan. Il n'est détaillé qu'en France, outre-mer compris.

L'IGN le fournit gratuitement mais limite les gros téléchargements. Au-delà d'environ 20 000
tuiles, soit une zone d'à peu près 200 km sur 200 km, la carte hors ligne affiche **« Trop
grande pour Plan IGN »** et ne télécharge rien. Demandez un Périmètre plus serré à la
coordination, ou touchez **Voir la zone**, puis **Choisir un autre fond** pour prendre Rues,
Sobre ou Nuit.

:::

### :icone[unplug] Reconnaître la perte de réseau {#reconnaître-la-perte-de-réseau}

Quand le serveur ne répond plus, un bandeau **« Liaison perdue »** indique depuis combien de
temps.

1. Touchez le bandeau pour réessayer.

[Le bandeau Liaison perdue, depuis 1 min, au-dessus de la Sortie en solo](/img/captures/fr/terrain/liaison-perdue.webp "© IGN")

**Exemple.** **Liaison perdue, depuis 1 min** : la carte téléchargée reste lisible.

### :icone[wifi-off] Continuer sans réseau {#continuer-sans-réseau}

La carte téléchargée s'affiche, et la plupart des gestes attendent le retour du réseau.

[La carte en Plan IGN pendant une absence de réseau annoncée, avec la Zone Vallon sans réseau](/img/captures/fr/terrain/hors-reseau.webp "© IGN")

**Exemple.** Dans le Vallon sans réseau, un changement de statut part au retour du réseau.

:::details

#### Ce qui marche {#ce-qui-marche}

- **La carte téléchargée** s'affiche, avec les POI et les Zones déjà chargés. Ces données
  restent disponibles même si vous redémarrez l'application, qui indique alors leur âge :
  **« Données du cache : il y a… »**.
- **Votre Tournée** reste affichée si vous redémarrez l'application : le tracé, les numéros,
  les totaux et la liste. Le téléphone ne garde que celle de votre Moyen, 7 jours au plus, et
  l'efface quand vous vous déconnectez ou changez de Moyen ou d'Opération. Au retour du réseau,
  la Tournée du serveur la remplace.
- **Passer au point suivant de votre Tournée** : **Naviguer** vous guide vers le point suivant
  avec le tracé et les consignes calculés avant la coupure. Vers un point sans chemin, la carte
  trace une ligne droite. Si vous vous écartez du tracé, l'application indique à quelle distance
  il se trouve et masque la durée : l'itinéraire est recalculé au retour du réseau.
- **Reprendre l'Opération** : si la liste des Opérations est indisponible, l'application
  propose de reprendre la dernière avec **Reprendre**.
- **Vos positions** sont gardées sur le téléphone puis envoyées au retour du réseau, sans geste
  de votre part.
- **Le SOS** est mis en attente. Voir [SOS](/securite/sos).
- **Les Check-in et la fin d'une Sortie en solo** sont mis en attente. Voir
  [Partir en solo](/securite/partir-en-solo).

Ces gestes sont mis en attente et partent au retour du réseau, dans l'ordre où vous les avez
faits :

- changer de statut, se mettre en Pause et en sortir ;
- envoyer un message ;
- créer un POI ;
- **Y aller**, **Je suis arrivé** et **Annuler le trajet** ;
- **Naviguer** vers le point suivant de votre Tournée.

L'application affiche **« Sera envoyé au retour du réseau »**.

Si, pendant la coupure, la coordination a retiré de votre Tournée le point visé ou a remplacé
votre trajet, le passage est annulé au retour du réseau. L'application affiche alors la Tournée
du serveur et, une seule fois, **« Tournée mise à jour »**.

#### Ce qui est refusé {#ce-qui-est-refusé}

Ces gestes ont besoin du serveur. Sans réseau, l'application les refuse avec un message, et rien
n'est changé :

- **Changer de Moyen** ;
- modifier ou supprimer un POI ;
- modifier sa tournée : ajouter ou retirer un point, la réorganiser ;
- démarrer une Sortie en solo, et annoncer **Partir sans réseau** ;
- se connecter, rejoindre une Opération, répondre à une invitation ;
- **Signaler un problème**, dans l'onglet **Plus** ;
- supprimer son compte.

#### Ce qui n'est pas garanti {#ce-qui-nest-pas-garanti}

**Lever le SOS**, **Prendre en charge** et **Lever l'alerte** ne sont pas mis en attente.
Sans réseau, le geste reste en suspens tant que l'application est ouverte, puis part au
retour du réseau.

Si le serveur ne répond pas, il échoue et l'application affiche **« Impossible de lever le SOS
pour l'instant »** ou **« Action impossible pour l'instant »**. Au retour du réseau, vérifiez
l'état de l'alerte et refaites le geste si besoin.

:::

## Sans réseau

- **Quand partent les gestes mis en attente ?** Au retour du réseau, dans l'ordre où vous les
  avez faits. La liste est dans [Ce qui marche](#ce-qui-marche).
- **Certains gestes sont refusés sans réseau.** L'app affiche un message. Voir
  [Ce qui est refusé](#ce-qui-est-refusé).
- **Lever le SOS, Prendre en charge et Lever l'alerte ne sont pas mis en attente.** Voir
  [Ce qui n'est pas garanti](#ce-qui-nest-pas-garanti).
- **Où s'arrête la carte téléchargée ?** Un trait vert marque son bord, avec **Fin de la carte
  hors ligne** près du trait, et l'extérieur est assombri. Les Moyens et les POI restent
  visibles au-delà. Pendant la navigation, seul le trait s'affiche.
- **Revenir sur la zone.** Quand la carte ne montre plus rien de la zone, l'app affiche **Hors
  de la carte téléchargée** et un bouton **Voir la zone**, avec la distance. Touchez-le.
- **Le téléchargement de la carte hors ligne demande du réseau.** S'il échoue, la feuille de la
  zone affiche **Téléchargement interrompu** et un bouton **Réessayer**. Réessayez quand le
  bandeau **« Liaison perdue »** a disparu.

## Limites et problèmes fréquents

- **Seuls Rues, Sobre, Nuit et Plan IGN s'emportent.** Satellite, Topo, Ortho IGN et
  Humanitaire restent grisés sans réseau.
- **« Aucun périmètre déclaré ».** La coordination n'a pas encore posé
  la zone couverte. Demandez-le à un Admin.
- **« Choisissez Rues, Sobre, Nuit ou Plan IGN. »** Le fond choisi ne s'emporte pas.
  Changez de fond, puis téléchargez.
- **« Trop grande pour Plan IGN ».** Le Périmètre dépasse la limite du Plan IGN. Voir
  [Emporter le Plan IGN](#plan-ign-pour-la-forêt-et-la-montagne).
- **La carte est grise hors de la zone couverte.** Seul le Périmètre est téléchargé. Sans
  réseau, un trait vert en marque le bord.
- **Des positions anciennes manquent.** Le téléphone garde les positions non envoyées trois
  jours au plus, et 20 000 au plus.
- **« File d'attente pleine ».** Le téléphone garde 200 gestes en attente au plus. Au-delà, le
  geste n'est pas gardé : refaites-le au retour du réseau.
- **Pendant une Pause, la position n'est pas captée.** Avec ou sans réseau.
