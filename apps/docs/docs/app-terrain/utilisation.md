---
sidebar_position: 3
title: Utiliser l'app au quotidien
icon: map
description: La carte, les messages et son statut au quotidien.
motsCles: [photo de profil, photo, avatar]
share_title: "Utiliser l'App Terrain"
share_description: "Les onglets Carte, Moi, Messages et Plus, et les bandeaux d'état de l'application."
---

# Utiliser l'App Terrain au quotidien

Le nom de l'opération est en haut de l'écran. En bas, **4 onglets** :

:::cartes

- **Carte** Votre position, l'équipe, les POI et les Zones.
- **Moi** Votre moyen, son statut et l'équipe sur le terrain.
- **Messages** Les fils avec la coordination et votre équipe.
- **Plus** Votre compte, la transmission de position et les réglages.

:::

Les responsables d'alerte voient un cinquième onglet, **Alertes**
([le détail](/securite/alertes)).

:::reperes[Le bandeau d'état]

- **Un seul bandeau** Au-dessus des onglets, le plus grave d'abord : **Localisation refusée**,
  **Moyen indisponible**, puis **Opération clôturée**.
- **Son action** **Autoriser** ou **Reprendre**, sur le bandeau lui-même.
- **Sur Moi** Pas de bandeau **Moyen indisponible** : **Reprendre** est sur la carte de votre
  moyen.
- **Plusieurs à la fois** Le bandeau affiche **+1** (ou plus), et **Voir** les déplie.

:::

Sur Android, le bouton ou le geste Retour ferme d'abord ce qui est ouvert : une bulle d'aide,
une fiche, un menu, la recherche de la carte ou le détail d'une alerte. Sinon, il revient à
l'onglet précédent.

Sur le premier onglet, Retour demande **Sortir de l'Opération ?** Tant que vous ne confirmez pas,
le suivi continue et votre moyen garde son statut.

## Carte

La carte occupe tout l'écran : votre position, celle de vos coéquipiers, les POI, les Zones et
vos destinations.

[La Carte de l'App Terrain : le nom de l'opération et le SOS en haut, l'affichage de la carte et la loupe à gauche, les POI, les Zones et les moyens sur le Plan IGN](/img/captures/fr/terrain/carte.webp "© IGN")

:::reperes[Où sont les boutons]

- **En haut** Le nom de l'opération à gauche, avec l'icône du moyen d'envoi utilisé, le **SOS** à
  droite.
- **En dessous, à gauche** **Affichage de la carte**, puis la **loupe**, qui ouvre la recherche
  (un lieu, un moyen, un POI).
- **En bas** **Ajouter un POI**, **Partir en solo** et **Centrer sur ma position**.
- **En bas à gauche** La barre d'échelle, qui donne la distance au zoom affiché.

:::

### Changer le fond de carte {#changer-le-fond-de-carte}

1. **Touchez Affichage de la carte.**\
   Une feuille s'ouvre en bas de l'écran.
2. **Touchez un des 8 fonds.**\
   **Rues**, **Sobre**, **Nuit**, **Satellite**, **Topo**, **Plan IGN**, **Ortho IGN** ou
   **Humanitaire**.

[Les fonds de carte de l'App Terrain, du plan au satellite](/videos/app-terrain/carte-et-fonds.mp4)

Le fond choisi porte une coche et s'applique tout de suite. Le téléphone le garde, même après un
redémarrage. Tant qu'aucun fond n'est choisi, la carte prend **Sobre** en thème clair et **Nuit**
en thème sombre.

La feuille a aussi deux interrupteurs, **Noms des Moyens** et **Noms des POI**, et la
[carte hors ligne](/carte/hors-ligne#côté-terrain).

Sans réseau, un seul fond reste disponible : celui de la carte hors ligne, ou à défaut celui
déjà affiché. Les autres sont grisés.

### Chercher un lieu, un moyen ou un POI {#chercher-un-lieu-un-moyen-ou-un-poi}

1. **Touchez la loupe.**\
   Un champ de recherche remplace le nom de l'opération. Le **SOS** reste à côté.
2. **Tapez un nom.**\
   Les **Moyens et POI** qui correspondent viennent tout de suite, puis les **Lieux** (adresses,
   villes).
3. **Touchez un résultat.**\
   Un moyen ou un POI : sa fiche s'ouvre et la carte se centre dessus. Un lieu : la carte y va,
   un repère s'y pose, avec une fiche et **Ajouter un POI ici**. La carte se déplace même quand
   elle suivait votre position ; fermer la fiche d'un lieu la fait suivre à nouveau.

[La recherche « citerne » : trois citernes dans Moyens et POI, avec leur distance, puis deux lieux](/img/captures/fr/terrain/recherche.webp)

- **Avant de taper**, la liste montre **Les plus proches**, moyens et POI, avec leur distance.
- **Ajouter un POI ici** fait choisir le Type, puis mène au formulaire du nouveau POI, déjà
  nommé et placé.
- **Sans réseau**, les moyens et POI restent cherchables, mais pas les lieux.
- **Sans votre position**, la liste est classée par nom, sans distance.
- **Pour fermer**, la flèche de retour, ou le Retour d'Android, referme la recherche et retire
  le repère.

### Ouvrir une fiche {#ouvrir-une-fiche}

Toucher un POI, un moyen ou une zone ouvre sa fiche en bas de l'écran. La carte reste visible
au-dessus, et le **SOS** reste utilisable.

La croix, un glissement vers le bas ou le bouton Retour d'Android referment la fiche. La fiche
d'un moyen donne son statut, sa distance, l'heure de sa dernière position et son équipage,
chacun avec sa photo.

Sur la carte, **Liaison perdue** (**Réessayer**) rejoint le bandeau d'état du bas, en tête : en
haut, il cacherait le SOS. Sur les autres onglets, il reste en haut de l'écran.

### Voir par où part un envoi {#voir-par-où-part-un-envoi}

Le nom de l'opération, en haut de la carte, montre chaque envoi à sa place : un point, un
message, un statut, une arrivée. Une position ne s'y affiche pas.

- **Au repos**, l'icône à côté du nom donne le moyen utilisé : Wi-Fi en bleu, données mobiles en
  vert canard, une icône barrée sans réseau.
- **Pendant l'envoi**, le nom laisse place à **« Envoi en Wi-Fi »** ou **« Envoi en données »**.
- **Reçu**, en vert pendant 2 secondes, veut dire que le serveur a confirmé l'envoi, jamais
  seulement qu'il est parti.
- **« 3 envois en attente »**, en orange, veut dire que rien ne peut partir. Ils partent dès que
  le réseau revient. Avec l'icône Wi-Fi ou données, le réseau est là mais le serveur ne répond
  pas : **Envois** dit alors **Serveur injoignable**.
- **Pendant un SOS**, le nom reste affiché. Le panneau du SOS dit où il en est.

Touchez le nom pour ouvrir **Envois** : les moyens d'envoi, puis chaque envoi en cours, en attente
ou reçu dans les dernières 24 heures, avec son heure et son état.

### Aller plus loin {#aller-plus-loin}

- [SOS](/securite/sos) et [Partir en solo](/securite/partir-en-solo)
- [Points d'intérêt (POI)](/carte/poi#côté-terrain) et [Zones](/carte/zones#côté-terrain)
- [Envoyer un moyen](/pilotage/envoyer-un-moyen#côté-terrain) pour une destination, et
  [Routage et tournées](/pilotage/routage#côté-terrain) pour plusieurs points à la suite
- [Hors ligne](/carte/hors-ligne)

## Moi

En haut, la carte de votre moyen : l'icône de son type, cerclée de la couleur de son statut, son
nom, son type et son équipe. À plusieurs à bord, une ligne nomme l'équipage, « Vous et Joël
Grange », avec les photos. Dessous, votre statut avec **Changer**, puis **Changer de Moyen** quand
l'opération le permet. Une destination envoyée par la coordination s'affiche sous cette carte.

Pendant une tournée, une ligne sous la destination nomme le point suivant, « Ensuite : Citerne de
Laval », et le nombre de points après lui. Touchez-la pour ouvrir la tournée sur la carte.

**Partir en solo** est aussi dans la carte de votre moyen, quand l'opération le permet.

Quand votre position ne part plus depuis une minute, une ligne orange le dit dans la même carte :
**Position périmée** ou **En attente d'envoi**, avec l'heure du dernier envoi si elle est connue.
Touchez-la pour voir le détail de la transmission. Rien ne s'affiche pendant la Pause.

En **Indisponible**, le statut passe en orange, avec **Reprendre**.

- L'affectation, **Choisir un Moyen**, **Créer mon Moyen** et **Changer de Moyen** :
  [Moyens et équipes](/equipe/moyens-et-equipes#côté-terrain).
- Le statut et la Pause : [Statuts et pause](/equipe/statuts-et-pause#côté-terrain).

**Sur le terrain** liste les autres moyens de votre organisation : d'abord **Votre équipe**, puis
chaque équipe sous son nom, puis **Sans équipe**. Chaque ligne donne le statut et l'équipage.
Touchez une ligne pour voir le moyen sur la carte. Un moyen sans position affiche **Sans
position**. Un moyen où personne n'est affecté affiche **Sans utilisateur** à la place de
l'équipage, dans la liste comme dans sa fiche sur la carte. Personne n'y reçoit les messages
dans l'app.

## Messages

Trois fils pour écrire à la coordination et à votre équipe, avec photos et PDF. Voir
[Messages et notifications](/app-terrain/notifications#côté-terrain).

La notification d'un message urgent commence par **« Urgent : »**.

Sans réseau, un message attend sous la mention **En attente d'envoi**, puis part dès que le
réseau revient.

[Le fil Coordinateur : trois messages Envoyé, puis « Arbre tombé sur le sentier » En attente d'envoi](/img/captures/fr/terrain/message-en-attente.webp)

Un message envoyé au moins 2 minutes après avoir été écrit, faute de réseau, garde son heure
d'écriture. Sous la bulle : **« 17:31 · Écrit à 14:02 »**. Touchez l'heure pour voir l'heure
d'écriture et l'heure de réception.

### Joindre un lieu {#joindre-un-lieu}

1. **Touchez le trombone, puis Joindre un lieu.**
2. **Choisissez le lieu :**
   - **Ma position** : votre dernière position connue, sans nouveau relevé. Grisée pendant une
     Pause ou sans position.
   - **Choisir sur la carte** : déplacez la carte sous le viseur, puis touchez **Joindre ce
     point**. Le SOS reste accessible.
   - Un point d'intérêt ou un moyen de votre organisation, du plus proche au plus loin. Un moyen
     en Pause ou sans position est grisé.
   - Un nom ou des coordonnées tapés dans la recherche.
3. **Touchez Envoyer.** Le texte est facultatif et des photos peuvent accompagner le lieu.

Un message porte un seul lieu. La croix le retire. Les lecteurs du fil voient le lieu tel qu'il
était à l'envoi : joindre un moyen leur montre sa position de ce moment.

Sans réseau, la liste vient des données gardées sur le téléphone, et le message attend avec son
lieu, même si l'app est fermée entre-temps.

### Mentionner un moyen {#mentionner-un-moyen}

1. **Tapez `@` en début de mot.** La liste des moyens s'ouvre au-dessus du champ, avec l'équipe de
   chacun.
2. **Continuez avec le début d'un mot du nom** : `@pat` propose « Patrouille col des Caux » et
   « Patrouille Romeyer ». Les accents et les majuscules ne comptent pas.
3. **Touchez le moyen.** Son nom apparaît en couleur dans le champ.

Les lecteurs du fil touchent le nom pour voir le moyen sur la carte. Modifier le nom dans le champ
en fait un texte ordinaire.

Le moyen mentionné n'est pas prévenu et ne voit pas le message s'il n'est pas dans le fil. Une
mention ne contient pas de position : un moyen en Pause peut être mentionné. Sans réseau, la liste
vient des données gardées sur le téléphone et le message part plus tard avec ses mentions.

## Plus

:::reperes[De haut en bas]

- **Compte** Votre photo, votre nom et votre e-mail, puis l'**Organisation**, votre **Rôle
  d'Opération**, le **Serveur** et la **Langue**. La ligne **Serveur** n'apparaît que si le
  téléphone peut changer de serveur ou n'est pas sur celui par défaut. Touchez votre nom pour
  [mettre ou changer votre photo](#mettre-ou-changer-votre-photo).
- **Transmission de position** Si votre position part bien. Voir
  [Vérifier la transmission](/app-terrain/suivi-position#vérifier-la-transmission).
- **Session** **Mettre le suivi en pause**, **Sortir de l'Opération** et **Se déconnecter**.
  Voir [Statuts et pause](/equipe/statuts-et-pause#sortir-de-lopération).
- **Notifications urgentes** Si les messages urgents et les Alertes peuvent sonner en mode
  silencieux.
- **Affichage** Le **Thème** : **Système**, **Clair** ou **Sombre**. **Système** suit le
  réglage du téléphone. Le choix reste après une déconnexion.
- **Aide et maintenance** **Aide** ouvre cette documentation. **Diagnostic** donne la
  journalisation, l'export des journaux et les versions. **Signaler un problème** écrit à
  l'équipe qui gère le serveur. Dans une Opération d'essai, **Signaler un usage abusif** écrit à
  hello@faufil.org, voir [Opération d'essai](/app-terrain/suivi-position#opération-dessai).
  **Compte et données** permet de
  [télécharger ses données](#télécharger-mes-données), d'effacer les données locales ou de
  supprimer son compte.

:::

[L'onglet Plus : Session, Notifications urgentes, le Thème en Clair, puis Aide et Diagnostic](/img/captures/fr/terrain/theme.webp "Sur iPhone, la carte Notifications urgentes dit que les messages urgents et les Alertes passent le mode Concentration, mais restent muets en mode silencieux.")

La version de l'app est tout en bas.

[Diagnostic : les Mesures de diagnostic, Maintenant, puis le début de Pipeline de position](/img/captures/fr/terrain/diagnostic.webp)

Quand l'instance relève les mesures de diagnostic, **Diagnostic** commence par la carte
**Mesures de diagnostic** : le dernier envoi et le nombre de mesures en attente sur le
téléphone. **Maintenant** donne le réseau, la batterie, la précision GPS, la dernière position
envoyée, l'économiseur de batterie et la Sortie en solo. Ces mesures sont relevées seulement
pendant le suivi de position, sans aucune position. L'administrateur de l'instance les voit
pendant 30 jours. Sur iPhone, le réseau s'affiche sans la force du signal.

### Mettre ou changer votre photo

1. **Touchez votre nom dans Compte.**
2. **Touchez Prendre une photo ou Choisir une photo.**
3. **Vérifiez la photo dans le rond, puis touchez Enregistrer.**\
   Rien n'est envoyé avant.

La photo s'affiche à côté de votre nom pour les membres de vos organisations et de vos
opérations.

Pour l'enlever, touchez votre nom puis **Retirer la photo** : vos initiales reviennent. Il faut
du réseau. Sans réseau, rien ne change et vous pouvez réessayer plus tard.

### Télécharger mes données {#télécharger-mes-données}

1. **Touchez Compte et données, puis Télécharger mes données.**\
   Le navigateur du téléphone ouvre la page Profil de l'App Coordination.
2. **Connectez-vous si la page le demande.**
3. **Touchez Télécharger mes données.**\
   Le zip arrive dans les téléchargements du téléphone.

[La feuille Compte et données : Télécharger mes données, Effacer les données locales et Supprimer mon compte](/img/captures/fr/terrain/telecharger-mes-donnees.webp)

Le contenu du zip est décrit dans
[Télécharger mes données](/app-coordination/connexion#télécharger-mes-données). Sur un boîtier
local, la ligne n'apparaît pas : le téléphone n'a pas d'adresse web à ouvrir.

### Signaler un problème {#envoyer-un-retour-à-léquipe-faufil}

1. **Touchez Signaler un problème.**
2. **Choisissez le type.**\
   Bug, Idée ou Autre.
3. **Écrivez votre message.**\
   Cochez au besoin **Joindre le journal de diagnostic**.
4. **Touchez Envoyer.**

[Signaler un problème : le type Bug, le message, Joindre le journal de diagnostic et Envoyer](/img/captures/fr/terrain/envoyer-un-retour.webp)

Ce retour va à l'équipe qui gère le serveur : **l'équipe Faufil** sur faufil.app, votre
Gestionnaire d'instance sur une instance auto-hébergée. Un message écrit dans un fil, lui, va à la
coordination de votre opération.
