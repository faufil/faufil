---
title: Messages et notifications
slug: /app-terrain/notifications
sidebar_position: 1
app: true
icon: message-square
description: Écrire à un Moyen, à une Équipe ou à tous.
share_description: "Écrire à toute l'opération, à une équipe ou à un moyen, et régler les notifications."
gestes: true
hide_table_of_contents: true
---

# Messages et notifications

## À quoi ça sert

Chaque message vit dans un **fil**, et le fil ouvert est le destinataire : il n'y a pas de
destinataire à choisir à part.

:::cartes

- **Tous** Toute l'Opération, coordination comprise.
- **Une Organisation** Un fil par Organisation, quand l'Opération en réunit au moins deux.
- **Une Équipe** Un fil par Équipe.
- **Un Moyen** Un fil par Moyen, lu par son équipage et la coordination.

:::

Un message n'est jamais modifié ni supprimé. Il peut porter des photos et des PDF, des deux
côtés. Seul un message de la coordination peut être marqué **Urgent**.

## Activer

Les Messages n'ont rien à activer, mais deux réglages comptent.

- **Le terrain peut-il écrire ?** Dans **Paramètres › Autorisations**, l'interrupteur
  **Répondre aux messages** (activé par défaut) laisse le terrain écrire. Désactivé, aucun
  Membre ni Acteur ne peut plus écrire, dans aucun fil. Seul un Admin de l'Opération le change.
- **Les notifications du téléphone.** Autorisez-les quand l'app le demande. Sans cette
  autorisation, l'onglet **Plus** le signale et les messages n'arrivent qu'à l'ouverture de
  l'app.

## Côté coordination

::groupe[Écrire]

### :icone[list] Choisir un fil {#les-fils}

L'onglet **Messages** liste les fils que vous pouvez lire.

1. Ouvrez l'onglet **Messages**.
2. Cliquez sur un fil, sous **Diffusion**, **Organisations**, **Équipes** ou **Moyens**.

[L'onglet Messages : les fils à gauche, le fil de Binôme Laval ouvert au milieu, la carte à droite](/img/captures/fr/coordination/messages.webp)

**Exemple.** Le fil **Toute l'Opération** écrit à tout le monde, celui de Binôme Laval à son
seul équipage.

:::details

Le fil **Toute l'Opération** s'appelle « Tous » sur le terrain.

Un Moyen porte l'icône de son type, dans un rond à la couleur de son statut. L'en-tête de son
fil montre aussi les photos de son équipage. Dans la conversation, chaque message reçu porte la
photo et le nom de son auteur, ou ses initiales s'il n'a pas de photo. Hors du fil d'un Moyen, le
Moyen de l'auteur suit son nom : « Marion Peyre · Binôme Laval · 14:46 ».

| Rôle d'Opération | Lit | Écrit |
| --- | --- | --- |
| Admin | tous les fils | tous les fils |
| Éditeur | Tous, son Organisation, les Équipes et Moyens de son Organisation | son Organisation, ses Équipes et ses Moyens, jamais Tous |
| Observateur | comme l'Éditeur | aucun fil |
| Membre, Acteur | Tous, son Organisation, son Équipe, son Moyen | Tous, son Équipe, son Moyen, s'il est affecté à un Moyen |

Sans droit d'écrire dans le fil ouvert, le champ laisse place à **Lecture seule** ; survolez-le
pour savoir pourquoi. Voir aussi [Rôles](/concepts/roles-visibilite).

#### Lien public {#lien-public}

Le lien public montre les messages sans le nom de leurs auteurs. Une photo ou un PDF y apparaît
comme « Image » ou « Document », sans pouvoir l'ouvrir. L'onglet **Fichiers** n'y est pas.

:::

### :icone[send] Écrire {#écrire}

Écrivez dans le fil ouvert : il est le destinataire.

1. Tapez le message dans le champ.
2. Cochez **Urgent** si besoin.
3. Appuyez sur **Entrée** pour envoyer. **Maj + Entrée** passe à la ligne.

[Un message est écrit à un Moyen depuis l'App Coordination](/videos/app-coordination/messages.mp4 "16 secondes, sans son.")

**Exemple.** « Fumée signalée au bois de Laval. Vous êtes les plus proches », marqué **Urgent**,
dans le fil de Binôme Laval.

:::details

Un message **Urgent** porte le badge **Urgent** des deux côtés et monte d'un niveau au Journal.

[Le fil de Guet Pas de Bret : un message ordinaire, puis un message marqué Urgent](/img/captures/fr/coordination/message-urgent.webp)

Pour répondre à un message reçu, survolez-le (ou atteignez-le au clavier) puis cliquez sur
**Répondre** : le message cité s'affiche au-dessus du champ, **Échap** ou la croix le retire. La
réponse part toujours dans le fil ouvert.

**Voir sur la carte** montre l'endroit d'où un message du terrain a été écrit. L'heure de la
position n'apparaît que si elle a plus de 5 minutes d'écart avec le message (« 10:23 · position
à 10:09 »).

Un envoi qui échoue affiche **Non envoyé · Réessayer** sous la bulle.

#### Écrire à plusieurs Moyens {#écrire-à-plusieurs-moyens}

Sélectionnez les Moyens sur la carte ou dans la liste, puis choisissez **⋯ › Message à
chacun** dans la barre de sélection. La fenêtre « Message à 3 moyens » liste les destinataires ;
au-delà de cinq, **Afficher les autres** déplie la liste. Écrivez le texte, cochez **Urgent** si
besoin, puis cliquez sur **Envoyer à 3 moyens**.

Le même texte part dans le fil de chaque Moyen, un message par fil, avec ses propres lectures. Il
n'y a pas de fil commun aux Moyens choisis, et pas de pièce jointe.

Les droits du tableau de « Choisir un fil » s'appliquent fil par fil : un Éditeur n'écrit qu'aux
Moyens de son Organisation. Les Moyens où vous ne pouvez pas écrire sont listés en gris et ne
comptent pas. Si vous ne pouvez écrire à aucun, l'entrée est grisée. Un message dit ensuite
combien de messages sont partis, et lesquels n'ont pas été envoyés, avec la raison.

:::

### :icone[paperclip] Joindre des photos et des PDF {#joindre-des-photos-et-des-pdf}

PNG, JPEG, WebP et PDF : dix fichiers au plus, 10 Mo chacun.

1. Cliquez sur le trombone, glissez les fichiers sur la conversation, ou collez une image dans
   le champ.
2. Ajoutez un texte si besoin : il devient facultatif.
3. Envoyez.

[Une photo jointe au-dessus du champ, avec le texte « Peux-tu repasser au-dessus de ce secteur ? »](/img/captures/fr/coordination/joindre-une-photo.webp "Photo : IGN")

**Exemple.** Une vue du drone, envoyée à Drone de veille avec « Peux-tu repasser au-dessus de ce
secteur ? ».

:::details

Un fichier refusé a sa ligne rouge avec la raison, les autres restent.

Pendant l'envoi, la bulle montre l'avancement et **Annuler**, qui remet le texte et les fichiers
dans le champ. Après une coupure, **Réessayer** n'envoie que les fichiers qui ne sont pas encore
arrivés.

Pendant un essai, l'espace est limité à 50 Mo. Quand il n'y a plus de place pour un fichier, le
message ne part pas : il revient dans le champ sans ce fichier, avec une ligne rouge « plus de
place, l'essai est à 50 Mo ». **Envoyer** le fait partir sans lui. Un message sans fichier part
toujours. Un Admin de l'Organisation propriétaire de l'Opération voit sous le champ **Voir la
consommation**.

Dans la conversation, les photos s'affichent en miniatures (quatre au plus, puis « +2 ») ; un PDF
montre son nom, sa taille et un lien de téléchargement.

:::

### :icone[map-pin-plus] Joindre un lieu {#joindre-un-lieu}

Un message peut porter un lieu : un point d'intérêt, un Moyen ou un point de la carte. Le lecteur
clique dessus pour le voir sur la carte.

1. Cliquez sur l'épingle à côté du trombone.
2. Choisissez dans la liste, tapez un nom ou collez des coordonnées.
3. Ajoutez un texte si besoin : il est facultatif.
4. Envoyez.

[La liste « Joindre un lieu » au-dessus du champ : les points d'intérêt du plus proche au plus loin, puis les Moyens grisés, et Choisir sur la carte](/img/captures/fr/coordination/joindre-un-lieu.webp)

**Exemple.** Dans le fil de Binôme Laval, « Citerne de Laval » avec « Faites le plein ici avant de
monter. »

:::details

La liste montre les points d'intérêt, puis les Moyens. Dans le fil d'un Moyen qui a une position,
elle va du plus proche au plus loin : un point d'intérêt montre sa distance, un Moyen l'heure de sa position. Ailleurs, elle suit l'ordre alphabétique. Un
Moyen en Pause ou sans position reste grisé, avec la raison, et ne peut pas être joint.

Des coordonnées collées sont lues dans les six formats de **Placer par coordonnées**. La liste
montre le point en degrés décimaux, avec le format reconnu.

Au clavier, les flèches parcourent la liste, **Entrée** joint le lieu et **Échap** ferme la liste.
Le curseur revient ensuite dans le champ.

**Choisir sur la carte** attend un clic sur la carte. **Annuler** ou **Échap** reviennent au
message sans perdre le texte. Quand la carte est repliée, ou sur un téléphone, Pilotage s'ouvre le
temps du clic, puis le fil revient.

Un message porte un seul lieu : en choisir un autre remplace le premier, la croix le retire. Le
lieu reste dans le brouillon quand vous changez de fil, et un envoi en échec le garde.

Le lieu est figé à l'envoi : un point d'intérêt déplacé ensuite ne change pas le message. Joindre un
Moyen montre sa position du moment à tous les lecteurs du fil.

**Message à chacun** ne porte pas de lieu.

:::

### :icone[at-sign] Mentionner un Moyen {#mentionner-un-moyen}

Tapez `@` puis le début du nom d'un Moyen pour le citer dans le texte. Le lecteur clique sur le nom
pour voir le Moyen sur la carte, à sa position actuelle.

1. Tapez `@` en début de mot.
2. Continuez avec le début d'un mot du nom : `@v` propose « Drone de veille » et « VTT de liaison ».
3. Choisissez à la souris, ou avec les flèches puis **Entrée**.

[Après « Rejoignez @v », la liste au-dessus du champ : Drone de veille, Patrouille Valcroissant et VTT de liaison, chacun avec son Équipe](/img/captures/fr/coordination/mentionner-un-moyen.webp)

**Exemple.** « Rejoignez @Drone de veille au parking » dans le fil de Binôme Laval.

:::details

La liste montre chaque Moyen avec son Équipe. Les accents et les majuscules ne comptent pas. Une
adresse e-mail n'ouvre pas la liste. **Échap** la ferme sans toucher au texte.

Le nom choisi apparaît en couleur dans le champ. Le modifier en fait un texte ordinaire ;
**Retour arrière** juste après le nom le retire en entier. Les mentions restent dans le brouillon
quand vous changez de fil.

Une mention ne prévient pas le Moyen et ne lui montre pas le message : seuls les lecteurs du fil le
lisent. Elle ne contient pas de position, donc un Moyen en Pause peut être mentionné.

:::

::groupe[Lire]

### :icone[image] Voir une photo en grand {#voir-une-photo-en-grand}

La photo s'ouvre sur fond sombre, avec le Moyen, l'auteur, l'heure et le texte du message.

1. Cliquez sur une miniature, ou atteignez-la au clavier et appuyez sur **Entrée**.
2. Passez à la photo suivante du message avec les flèches.
3. Fermez avec **Échap** ou la croix.

[Une photo du drone en grand, avec Voir sur la carte, Répondre, Télécharger et Retirer en haut](/img/captures/fr/coordination/photo-en-grand.webp "Photo : IGN")

**Exemple.** « Drone de veille, Ivan Costa · 15:12 · 1 sur 2 », puis la deuxième vue avec la
flèche.

:::details

En haut à droite : **Voir sur la carte** (si le message a une position), **Répondre** (si vous
pouvez écrire dans le fil) et **Télécharger**. La fermeture vous ramène sur la miniature.

#### Retirer une photo ou un PDF {#retirer-une-photo-ou-un-pdf}

Un Admin de l'Opération peut retirer un fichier envoyé par erreur : **Retirer** dans la vue d'une
photo, ou l'icône de corbeille qui apparaît au survol d'un PDF. Le retrait est définitif et vaut
pour tout le monde ; une confirmation le demande, avec **Annuler** sélectionné par défaut.

À la place du fichier, la conversation affiche « Image retirée » ou « Document retiré », sur tous
les postes ouverts, sans recharger la page. Une photo ouverte au moment du retrait affiche aussi
« Image retirée ». Le Journal note le retrait, sans le nom du fichier.

:::

### :icone[list-filter] Retrouver les fichiers {#retrouver-les-fichiers}

L'onglet **Fichiers** rassemble les photos et les PDF des messages que vous pouvez lire, jour par
jour.

1. Ouvrez l'onglet **Fichiers**, entre **Messages** et **Journal**.
2. Choisissez **Tous**, **Photos** ou **Documents**.
3. Filtrez au besoin avec **Tous les Moyens** et **Toutes les dates**.

[L'onglet Fichiers : un PDF de la coordination et trois photos de Drone de veille](/img/captures/fr/coordination/fichiers.webp "Photo : IGN")

**Exemple.** « consignes.pdf », envoyé par la coordination, et trois photos de Drone de veille :
**Tous 4**, **Photos 3**, **Documents 1**.

:::details

Les fichiers vont du plus récent au plus ancien. La carte reste visible à droite.

- **Tous**, **Photos** et **Documents** comptent les fichiers de chacun. La taille des fichiers
  affichés s'inscrit à côté du titre.
- **Tous les Moyens** et **Toutes les dates** filtrent par Moyen de l'auteur et par jour :
  aujourd'hui, hier ou un jour choisi. Les filtres restent dans l'adresse de la page.
- Chaque fichier porte le Moyen de son auteur. Un fichier envoyé depuis l'App Coordination porte
  « Coordination » et le nom de l'auteur.
- Au survol d'un fichier, ou au clavier, **Voir le message** ouvre le fil sur ce message.
  **Télécharger** l'enregistre, et un Admin de l'Opération peut le **Retirer**.
- Cliquez sur une photo pour la voir en grand.

L'onglet suit les droits des fils (voir le tableau de « Choisir un fil ») : nombres et taille ne
comptent que ce que vous pouvez lire. Un fichier envoyé ou retiré sur un autre poste apparaît ou
disparaît sans recharger la page.

:::

### :icone[check-check] Savoir qui a lu {#savoir-qui-a-lu}

Sous un message de la coordination dans un fil de groupe, **Lu par 3 Moyens sur 5** compte les
lectures.

1. Cliquez sur **Lu par…** sous le message.
2. Lisez, Moyen par Moyen, **Lu** ou **Pas encore lu**.

[La liste Lu par 7 Moyens sur 10 ouverte sous un message à Toute l'Opération](/img/captures/fr/coordination/lu-par.webp)

**Exemple.** « Lu par 7 Moyens sur 10 » : Patrouille Valcroissant, VTT de liaison et Patrouille
col des Caux n'ont pas encore lu.

:::details

Dans le fil d'un Moyen, la bulle indique seulement **Lu** ou **Pas encore lu**. Un Moyen compte
comme lu dès qu'une personne de son équipage a lu le message.

Seuls un Admin et un Éditeur voient ces lectures ; un Éditeur, seulement pour les messages écrits
par son Organisation. Le terrain ne voit pas si la coordination l'a lu.

:::

### :icone[message-square] Lire les messages non lus {#messages-non-lus}

Un message du terrain est non lu pour vous tant que vous n'avez pas affiché son fil, fenêtre
visible.

1. Regardez la pastille de l'onglet **Messages** : elle compte vos non lus.
2. Cliquez sur **Non lus** pour ne garder que les fils qui en ont.
3. Ouvrez un fil : **Nouveaux messages** marque le premier non lu.

[Le filtre Non lus : Guet Justin et Binôme Laval ont chacun un message non lu](/img/captures/fr/coordination/messages-non-lus.webp)

**Exemple.** Avec **Non lus**, il reste Toute l'Opération (le fil ouvert), Guet Justin et Binôme
Laval.

:::details

Chaque personne de la coordination a ses propres non lus. La pastille compte tous fils confondus
(99+ au plus), et le même nombre précède le titre de l'onglet du navigateur. **Non lus** garde
aussi le fil ouvert.

:::

### :icone[map-pin] Répondre depuis la carte {#bulle-sur-la-carte}

Quand le terrain écrit, une bulle s'ouvre 10 secondes sur la carte, au-dessus du Moyen qui a
écrit.

1. Survolez la bulle pour mettre la barre en pause.
2. Cliquez sur **Répondre**, ou sur le texte pour ouvrir le fil.
3. Fermez avec la croix ou **Échap**.

[La bulle de Guet Pas de Bret sur la carte : « La fumée a disparu côté Laval. »](/img/captures/fr/coordination/bulle-sur-la-carte.webp)

**Exemple.** « La fumée a disparu côté Laval », au-dessus de Guet Pas de Bret, à 15:42.

:::details

La bulle donne le nom du Moyen, l'heure et deux lignes du message. Une barre se remplit pendant
10 secondes, puis la bulle se ferme. Elle ne laisse aucun point sur la carte. Au clavier,
atteignez la bulle pour mettre la barre en pause et faire apparaître **Répondre** et la croix.

- La bulle suit le Moyen s'il se déplace. S'il est dans un groupe, elle s'ouvre au-dessus du
  groupe.
- Si le Moyen est hors de la vue, s'il n'a pas de position sur la carte ou si l'auteur n'est sur
  aucun Moyen, la bulle s'ouvre en bas à gauche de la carte et le précise.
- Plusieurs messages à la suite : la bulle montre le dernier et compte les autres.
- Aucune bulle quand le fil est déjà ouvert dans l'onglet **Messages**, ni pendant le rejeu.

L'App Coordination n'émet aucun son et aucune notification du navigateur.

:::

### :icone[smartphone] Sur un téléphone {#sur-un-téléphone}

Sous 768 pixels de large, l'onglet **Messages** liste les fils sur tout l'écran.

1. Touchez un fil : la conversation s'ouvre en plein écran.
2. Écrivez, puis touchez la flèche pour envoyer.
3. Touchez la flèche de retour, ou le retour du navigateur, pour revenir à la liste.

[Sur un téléphone, le fil de Binôme Laval en plein écran, le champ en bas](/img/captures/fr/coordination/messages-telephone.webp)

**Exemple.** Le fil de Binôme Laval, puis **Carte** pour voir où il se trouve.

:::details

- Aucun fil n'est ouvert à l'arrivée : un message n'est marqué lu qu'une fois sa conversation
  affichée.
- La loupe à droite du titre ouvre la recherche et le filtre **Non lus**.
- **Entrée** passe à la ligne. Seule la flèche envoie.
- **Carte**, dans l'en-tête du fil d'un Moyen, ouvre **Pilotage** centré sur ce Moyen. Le retour
  ramène à la conversation.
- Un appui long sur un message ouvre **Répondre**, **Voir sur la carte** et, sous un message de
  la coordination, la liste **Lu par**.
- Une photo s'ouvre en plein écran. Écartez deux doigts pour zoomer.
- Le texte en cours et les fichiers joints restent dans le fil quand vous revenez à la liste.
- **Message**, depuis la fiche d'un Moyen, ouvre son fil. Le retour ramène à la fiche.
- **Fichiers**, dans **Plus**, montre les photos sur deux colonnes et les filtres sur une ligne
  qui défile. Le menu **⋯** d'un fichier propose **Télécharger**, **Voir le message** et, pour un
  Admin, **Retirer**.

:::

## Côté terrain

### :icone[message-square] Choisir à qui écrire {#choisir-à-qui-écrire}

L'onglet **Messages** a trois onglets, et celui que vous ouvrez est le destinataire.

1. Touchez l'onglet **Messages**.
2. Choisissez **Coordinateur**, **Mon équipe** ou **Tous**.
3. Écrivez, puis touchez la flèche.

[L'onglet Messages, sur Coordinateur : une photo envoyée, puis la réponse de la coordination](/img/captures/fr/terrain/messages.webp)

**Exemple.** Sur **Coordinateur**, le fil de Patrouille Valcroissant : votre équipage et la
coordination le lisent.

:::details

- **Coordinateur** : le fil de votre Moyen, lu par votre équipage et par la coordination.
- **Mon équipe** : le fil de votre Équipe, lu par ses équipages et par la coordination. Absent si
  votre Moyen n'a pas d'Équipe.
- **Tous** : toute l'Opération, coordination comprise. Les messages adressés à votre Organisation
  s'y affichent aussi.

Sans Moyen, seul **Tous** est proposé, en lecture. Si l'Opération le permet, **Choisir un
Moyen** ouvre la liste des Moyens : une fois le Moyen choisi, vous pouvez écrire.

Un message que vous envoyez porte votre dernière position connue ; pendant une Pause, il part
sans position. Depuis le terrain, un message ne peut pas être marqué urgent.

:::

### :icone[reply] Lire et répondre {#lecture-et-pastille}

Ouvrir un onglet enregistre votre lecture de ses messages, sans geste de votre part.

1. Touchez la notification, ou l'onglet **Messages**.
2. Touchez **Répondre** sous un message.
3. Écrivez votre réponse, puis envoyez.

[Un message de la coordination est ouvert depuis le bandeau affiché dans l'app, puis reçoit une réponse](/videos/app-terrain/messages.mp4 "23 secondes, sans son.")

**Exemple.** « Bien reçu. Tu redescends par le même chemin ? », de Claire Vernet · Coordinateur, et
la réponse « Non, par le sud ».

:::details

Une pastille sur l'onglet **Messages** compte les messages non lus : de 1 à 9, puis « 9+ ».
Chaque onglet porte aussi son propre point.

**Répondre** cite le message d'origine pour donner du contexte, mais votre réponse part toujours
dans l'onglet ouvert.

Chaque message reçu porte la photo et le nom de son auteur, suivis de son Moyen
(« Rose Amblard · Guet Pas de Bret ») ou de « Coordinateur » pour un message de la coordination
(« Claire Vernet · Coordinateur »). Si le téléphone ne connaît pas le Moyen, le nom s'affiche seul.
Une citation porte aussi le nom de son auteur.

#### Photos et PDF reçus {#photos-et-pdf-reçus}

- **Photo** : touchez la miniature pour l'ouvrir en plein écran. Écartez deux doigts pour zoomer,
  glissez pour passer à la photo suivante. Le bouton Retour d'Android ou la croix ferme la vue.
- **PDF** : touchez-le pour l'ouvrir dans le lecteur de PDF du téléphone. Sans lecteur installé,
  l'app affiche « Aucun lecteur de PDF sur ce téléphone ».

Les fichiers gardés sur le téléphone sont effacés à la déconnexion.

:::

### :icone[paperclip] Envoyer une photo ou un PDF {#envoyer-une-photo-ou-un-pdf}

Jusqu'à 10 fichiers par message, et le texte devient facultatif.

1. Touchez le trombone, à gauche du champ.
2. Choisissez **Prendre une photo**, **Choisir une photo** ou **Choisir un PDF**.
3. Ajoutez un texte si besoin, puis envoyez.

[Une photo prête à partir au-dessus du champ, avec le texte « La fumée vue d'ici. »](/img/captures/fr/terrain/envoyer-une-photo.webp)

**Exemple.** Une photo de la fumée, avec « La fumée vue d'ici. », dans l'onglet
**Coordinateur**.

:::details

- Les fichiers choisis s'affichent au-dessus du champ. La croix en retire un.
- Une photo est réduite sur le téléphone avant l'envoi. Un PDF part tel quel, 10 Mo au plus.
  Un autre type de fichier est refusé, avec sa raison.
- Sous la bulle : « En attente d'envoi », puis l'avancement, puis « Envoyé ». Vos autres messages,
  vos POI et vos changements de statut n'attendent pas la fin de l'envoi.
- **Refusé** : la raison s'affiche sous la bulle, avec **Réessayer** et **Supprimer**.
- **Essai plein** : quand l'essai n'a plus de place pour un fichier, le texte part quand même.
  La bulle affiche « Photo non envoyée, plus de place » (ou « Document non envoyé ») et, dessous,
  « Envoyé sans la photo ». Les fichiers qui tiennent partent avec le texte. Un message sans texte
  dont aucun fichier ne tient ne part pas : **Réessayer** une fois de la place libérée, ou
  **Supprimer**. Seul l'auteur voit cette mention ; les autres reçoivent un message normal.
- **Appareil photo refusé** : l'app affiche « Autorisez l'appareil photo dans les réglages »,
  avec un bouton qui ouvre les réglages. Vous pouvez toujours choisir une photo existante.

:::

### :icone[bell-ring] Être prévenu {#ce-qui-fait-sonner-le-téléphone}

Le téléphone affiche une notification pour un message de la coordination, une Alerte et
l'arrivée.

1. Autorisez les notifications quand l'app le demande.
2. Sur Android, accordez l'accès « Ne pas déranger » dans **Plus › Notifications urgentes**,
   pour qu'un SOS et un message **Urgent** sonnent aussi en « Ne pas déranger ».
3. Touchez une notification pour ouvrir l'onglet où elle mène.

[La notification « Urgent : Claire Vernet » sur l'écran d'accueil : « Le feu passe la crête côté sud. »](/img/captures/fr/terrain/notification-urgente.webp "Sur iPhone, un message urgent passe le mode Concentration, mais reste muet en mode silencieux.")

**Exemple.** « Le feu passe la crête côté sud. Redescends au refuge maintenant. », de Claire
Vernet, téléphone verrouillé.

:::details

Aujourd'hui, le téléphone affiche une notification pour trois événements :

- Un **message de la coordination**. L'app vérifie les nouveaux messages toutes les 15 secondes,
  y compris en arrière-plan. La notification montre le nom de l'auteur et le début du message.
  Elle ne s'affiche pas quand l'onglet **Messages** est ouvert, ni pour un message écrit depuis le
  terrain.
- Une **Alerte**, sur le téléphone d'un Responsable d'alerte, d'un Admin ou d'un Éditeur. L'app
  vérifie les Alertes toutes les 15 secondes, y compris en arrière-plan. La notification dit la
  cause et la personne, et pour un SOS la distance qui vous en sépare. Elle ne donne jamais de
  coordonnées. Elle s'affiche à l'ouverture de l'Alerte, puis une
  seconde fois si personne ne l'a prise en charge au bout de 10 minutes. Une Alerte déjà ouverte
  au lancement de l'app s'affiche aussi, si personne ne l'a prise en charge. Rien ne s'affiche
  pour l'Alerte que vous avez déclenchée vous-même, ni quand l'onglet **Alertes** est ouvert.
  Toucher la notification ouvre l'onglet **Alertes**.
- L'**arrivée** : votre Moyen est à moins de 50 m de sa destination. Tout l'équipage est prévenu,
  vous compris, même si vous êtes seul sur le Moyen. Si vous appuyez sur **Je suis arrivé**, seuls
  les autres équipiers sont prévenus. Le téléphone repère lui-même l'arrivée : la notification
  s'affiche aussitôt, réseau ou non, et une seule fois, même quand le serveur la confirme ensuite.
  App ouverte, elle ne s'affiche pas si vous regardez déjà l'onglet où elle mène. Téléphone en
  poche ou écran éteint, elle s'affiche toujours. Elle dit « Arrivée : » suivi du nom du point.
  Dans une tournée, elle donne le point suivant et sa distance, ou « Tournée terminée ».

#### Notifications envoyées par le serveur {#notifications-envoyées-par-le-serveur}

Sauf sur une instance auto-hébergée, le serveur envoie aussi une notification : sur Android par
Firebase Cloud Messaging, le service de Google, et sur iPhone par celui d'Apple. Elle arrive même
quand l'app est fermée, pour ces trois événements et pour les autres : nouvelle destination,
affectation, statut changé par la coordination, changement d'Équipe, tournée mise à jour. Un
événement qui arrive par l'app et par le serveur ne s'affiche qu'une fois. Sur Android, il faut un
téléphone avec les services Google.

Ce qui passe par Google ou Apple dit seulement le type d'événement, jamais un nom, un texte ni une
position. À la réception, le téléphone demande le reste au serveur Faufil, avec votre session : la
personne, le texte du message, le nom de la destination et sa distance, le nouveau statut. Le
serveur ne répond qu'aux destinataires de l'événement encore membres de l'Opération.

- **Sans réponse en 3 secondes** (serveur lent, pas de réseau), la notification sonne avec le texte
  général, par exemple « Vous avez reçu un message. ». Si la réponse arrive ensuite, le texte se
  complète sans sonner une deuxième fois.
- **La distance** est mesurée à vol d'oiseau depuis votre dernière position, si elle date de moins
  de 30 minutes. La notification ne donne jamais de coordonnées.
- **Écran verrouillé** : si vous avez réglé Android pour masquer le contenu des notifications,
  seul le nom de l'app s'affiche.
- **Sur iPhone, quand l'app est fermée**, la notification garde le texte général, écrit dans la
  langue de l'iPhone.

**Ouverture de l'Opération.** Quand l'Opération passe à « Ouverte », chaque personne affectée à un
Moyen reçoit « Opération ouverte » : « Ouvrez Faufil pour envoyer votre position. ». La personne
qui l'a ouverte la reçoit aussi, si elle est affectée à un Moyen. La notification sonne comme une
nouvelle destination.

- Touchez la notification, ou **Ouvrir**, pour ouvrir l'app sur cette Opération, même si une autre
  est affichée.
- La notification disparaît quand vous ouvrez l'Opération.
- Rien ne s'affiche si l'app montre déjà cette Opération, ou si l'Opération n'est plus ouverte
  quand la notification arrive. Sur iPhone, app fermée, ce dernier cas n'est pas vérifié.
- Un Observateur et une personne sans Moyen ne reçoivent rien. La clôture et le retour en
  préparation n'envoient pas de notification.

:pastille[Auto-hébergement] Les autres événements ne font pas encore sonner le téléphone.

La notification permanente de suivi, silencieuse, affiche le statut de votre Moyen et l'heure de
la dernière position. Sur Android, une deuxième notification s'ajoute en route, sans réseau ou
pendant une Sortie en solo ([La notification de suivi](/app-terrain/suivi-position#la-notification-de-suivi-android)).
Elles se mettent à jour en arrière-plan, sans sonner. Le reste apparaît quand vous ouvrez l'app.

#### Les boutons des notifications {#boutons-des-notifications}

Certaines notifications ont des boutons :

- SOS, Check-in manqué, Perte de signal, immobilité : **Prendre en charge** et **Carte**.
- Message de la coordination : **Répondre**.
- Nouvelle destination : **Accepter** et **Itinéraire**.
- Suivi, en route : **Je suis arrivé** et **Itinéraire**.
- Opération ouverte : **Ouvrir**.
- Sortie en solo : **Tout va bien**.

Ce que font les boutons :

- **Prendre en charge** et **Je suis arrivé** ouvrent l'app, qui demande de déverrouiller le
  téléphone : un appui dans la poche ne fait rien. L'app fait le geste et montre le résultat.
- **Carte** et **Itinéraire** ouvrent la **Carte**, sur l'Alerte ou sur le trajet.
- **Répondre** et **Accepter** n'ouvrent pas l'app. La réponse cite le message et part dans le
  même fil. La notification dit ensuite « Réponse envoyée », ou « Partira au retour du réseau »
  tant que le serveur ne l'a pas reçue.
- Dans un fil où vous ne pouvez pas écrire, la notification n'a pas de bouton **Répondre**.
- Une Information, une batterie faible et une Alerte déjà prise en charge n'ont pas de bouton.
- Pour une autre Opération que celle ouverte, l'app propose de l'ouvrir. Le geste ne part jamais
  dans une autre Opération.
- Session expirée : la notification dit « Non envoyé. Ouvrez Faufil pour vous reconnecter. ».

Limites :

- **Sur iPhone, app fermée**, **Répondre** s'affiche aussi dans un fil où vous ne pouvez pas
  écrire. Rien ne part, et la notification dit « Vous ne pouvez pas répondre dans ce fil. ».
- **Un message vu par l'app avant le serveur** (la vérification toutes les 15 secondes) n'a pas de
  bouton **Répondre**. Touchez la notification pour répondre dans l'onglet **Messages**.
- :pastille[Auto-hébergement] **Répondre** et **Accepter** n'existent que sur les notifications
  envoyées par le serveur. Les notifications des Alertes ont leurs boutons.

#### Notifications urgentes {#notifications-urgentes}

Sur Android, chaque type de notification a son propre canal, avec un son et une pastille de couleur à
droite. Vous pouvez couper un canal dans les réglages Android de l'app sans couper les autres.

- **SOS** : un SOS, un SOS sans prise en charge. Alarme de 30 secondes et vibration longue. Sonne
  en mode silencieux, et en « Ne pas déranger » si l'accès est accordé.
- **Urgent** : un message **Urgent**, un Check-in manqué, une Perte de signal. Trois coups et trois
  vibrations. Sonne en mode silencieux, et en « Ne pas déranger » si l'accès est accordé.
- **Messages** : un message de la coordination. Un son court et une vibration. En mode
  silencieux, vibre ou reste muet. Muet en « Ne pas déranger ».
- **Destinations** : une destination reçue ou retirée, l'arrivée. Deux notes et deux vibrations.
  En mode silencieux, vibre ou reste muet. Muet en « Ne pas déranger ».
- **Point suivant** : le passage automatique au point suivant d'une tournée. Une note courte et
  basse, une vibration brève. La notification dit « En route ». Vous pouvez couper ce canal seul.
- **Informations** : affectation, statut, Équipe, tournée, Batterie faible, Alerte prise en
  charge ou close. Aucun son.

SOS et Urgent sonnent sur le volume des alarmes. L'alarme d'un SOS s'arrête au bout de
30 secondes, ou quand vous écartez la notification. Pour qu'ils sonnent en « Ne pas déranger »,
accordez l'accès dans le réglage **Notifications urgentes** de l'onglet **Plus**.

Une destination reçue, son retrait et l'arrivée de votre Moyen partagent une seule notification :
la dernière remplace la précédente. Une arrivée qui parvient en retard ne remplace pas une
destination plus récente.

Un canal coupé avant la mise à jour reste coupé. Si vous aviez coupé « Alertes et messages
urgents », SOS et Urgent restent coupés.

Sur iPhone, chaque type a le même son que sur Android et sa pastille à droite, sauf les Messages.
SOS et Urgent passent le mode Concentration, mais restent muets en mode silencieux. Messages et
Destinations sont muets en mode silencieux et en Concentration. Les Informations s'affichent sans
son. Le passage au point suivant joue sa note courte, sans vibration propre : l'iPhone ne laisse
pas l'app choisir la vibration.

#### Ce qui disparaît seul {#ce-qui-disparait-seul}

- **Message** : quand vous le lisez dans l'app.
- **Destination reçue** : remplacée par l'arrivée ou par le retrait.
- **Arrivée, destination retirée** : à la destination suivante, sinon au bout de 12 heures.
- **Information** : au bout de 12 heures sur Android. Sur iPhone, à l'ouverture de l'app.
- **Déconnexion** : toutes les notifications de la session.

SOS et Urgent restent jusqu'à leur prise en charge, voir
[Notifications des Alertes](/securite/alertes#notifications).

:::

## Sans réseau

- **Un message écrit sans réseau part au retour du réseau.** Il attend avec **En attente
  d'envoi**. La file garde 200 envois au plus.
- **Le serveur refuse un message en attente.** Son texte revient dans le champ, et **Ignorer ce
  message refusé** le retire.
- **Un message avec photos ou PDF attend avec ses fichiers.** Même si vous fermez l'app, il part
  tout seul au retour du réseau. Si vous vous déconnectez, il est compté comme un message en
  attente, puis effacé du téléphone.
- **Une photo ou un PDF déjà ouvert se rouvre sans réseau.** Sinon, l'app affiche « Pas de
  réseau » avec **Réessayer**.
- **Côté coordination, il n'y a pas de file d'attente.** Un message non envoyé est perdu si vous
  rechargez la page.

## Limites et problèmes fréquents

- **Rien ne sonne quand l'app est fermée.**
  :pastille[Auto-hébergement]{#sur-une-instance-auto-hébergée-rien-ne-sonne-quand-lapp-est-fermée}
  Si le système arrête l'app, les messages et les Alertes n'apparaissent qu'à sa réouverture. Pour une Alerte,
  l'e-mail reste le recours. Le Journal et l'App Coordination restent la référence.
- **Sur un Android sans les services Google, rien ne sonne non plus quand l'app est fermée.**
  Comme sur une instance auto-hébergée, les messages et les Alertes n'apparaissent qu'à la
  réouverture de l'app.
- **Un Éditeur ne peut pas écrire dans « Tous ».** Seul un Admin le peut.
- **Une photo HEIC est refusée.** Convertissez-la en JPEG.
- **Un message compte comme lu dès que son onglet s'affiche sur le téléphone.** Même si
  personne ne l'a regardé de près.
