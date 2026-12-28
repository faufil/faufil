---
title: Inviter
sidebar_position: 1
app: true
icon: qr-code
description: Ajouter des personnes, par QR code, par e-mail ou depuis l'Organisation.
gestes: true
hide_table_of_contents: true
share_title: "Inviter des personnes"
share_description: "Faire entrer des personnes dans une opération par QR code, par e-mail ou depuis l'organisation, et choisir leur rôle."
---

# Inviter

## À quoi ça sert

[Les Paramètres de l'Opération : le bouton Inviter, le bloc À régler et la carte Participants](/img/captures/fr/coordination/parametres.webp "Participants compte les personnes, les invitations en attente et les QR codes actifs.")

Faire entrer des personnes dans une Opération, avec un rôle. La fenêtre **Ajouter des
personnes** propose trois façons :

:::cartes

- **Ajouter** Pour une personne déjà membre de votre Organisation. Elle entre sans étape
  d'acceptation.
- **Inviter par e-mail** Pour une personne précise, à l'avance. Elle accepte l'invitation.
- **QR code ou lien** Pour un groupe, sur place. Chacun scanne et rejoint en une minute, sans mot
  de passe.

:::

Faire entrer quelqu'un dans une Opération ne le fait pas entrer dans votre Organisation, sauf si
vous le demandez. Les deux rôles sont distincts, voir [Rôles](/concepts/roles-visibilite).

## Activer

Rien à activer. Inviter est réservé à l'Admin et à l'Éditeur de l'Opération. Un Éditeur invite
toujours au nom de sa propre Organisation.

Le bouton **Ajouter des personnes** (icône de personne avec un +) ouvre une fenêtre pour
ajouter, inviter ou affecter des personnes. Il se trouve dans **Pilotage** et en haut à droite de
**Paramètres › Participants**.

Dans la **Vue d'ensemble** des Paramètres, le bouton **Inviter** mène à Participants, comme la
ligne **Aucun Participant invité** du bloc **À régler**. Une Opération en lecture seule ou
clôturée n'a ni ce bouton ni ce bloc.

## Côté coordination

::groupe[Faire entrer]

### :icone[user-plus] Ajouter des personnes {#ajouter-des-personnes}

Les membres de votre Organisation entrent tout de suite, sans e-mail.

1. Dans **Pilotage** ou **Paramètres › Participants**, cliquez sur **Ajouter des personnes**.
2. Laissez **Nom ou adresses e-mail** vide pour voir les membres absents, ou tapez un nom.
3. Cliquez sur **Ajouter** sur la ligne d'une personne, ou sur **Tout ajouter**.

[La fenêtre Ajouter des personnes : trois membres de l'Organisation à ajouter, une invitation en attente](/img/captures/fr/coordination/ajouter-des-personnes.webp)

**Exemple.** Awa Diallo, Lucie Ferrand et Simon Roche entrent d'un coup avec **Tout ajouter
(3)**.

:::details

Dans **Pilotage**, le bouton se trouve dans l'en-tête, entre **Filtres** et **Modifier**. En mode
**Modifier**, **Ajouter un utilisateur** ouvre la même fenêtre. Elle s'affiche à droite du
panneau, par-dessus la carte : le panneau reste visible et se met à jour à chaque ajout.

Dans **Paramètres › Participants**, la fenêtre s'ouvre sous le bouton. Le tableau et les
compteurs des onglets se mettent à jour à chaque ajout ou invitation.

Le champ **Nom ou adresses e-mail** accepte trois choses :

- **Rien** : la fenêtre liste les membres de votre Organisation qui ne sont pas dans
  l'Opération, puis les **Invitations en attente**. **Tout ajouter** ajoute tous ces membres
  d'un coup, après un second clic de confirmation. Les Agents n'en font pas partie.
- **Un nom** : la recherche porte sur votre Organisation, l'Opération et les invitations, sans
  tenir compte des accents ni des majuscules.
- **Une ou plusieurs adresses**, séparées par des espaces, des virgules, des points-virgules ou
  des retours à la ligne. `Nom <adresse>` est accepté, et une liste collée depuis un tableur
  aussi. 50 adresses au plus à la fois.

Chaque personne a une ligne, avec ce qui est possible pour elle :

| Situation | Bouton |
| --- | --- |
| Membre de votre Organisation, pas dans l'Opération | **Ajouter** : elle entre tout de suite, sans e-mail |
| Dans l'Opération, sans Moyen | **Affecter** : choisissez un Moyen, ou **Nouveau moyen à son nom** |
| Sur un Moyen | aucun |
| Adresse qui n'est pas dans l'Opération | **Inviter** : un e-mail part, voir [Par e-mail](#par-e-mail) |
| Déjà invitée | **Renvoyer**, et la croix pour annuler l'invitation après confirmation |
| Invitation expirée | **Renvoyer** : le lien vaut 30 jours de plus |
| E-mail non envoyé | **Réessayer** |

Avec plusieurs adresses, un seul bouton lance toutes les actions, par exemple **Ajouter 1
personne et en inviter 2**. Les envois partent l'un après l'autre. Un échec reste sur sa ligne et
n'arrête pas les suivants. Fermer la fenêtre n'arrête pas un envoi : en la rouvrant, vous
retrouvez les lignes en cours et les échecs.

En bas de la fenêtre :

- **Rôle** vaut pour l'ajout, l'invitation et le QR code. Membre par défaut. Seul un Admin peut
  donner le rôle Admin, et jamais par QR code.
- **Organisation** apparaît pour un Admin quand plusieurs Organisations participent. Elle vaut
  pour les invitations et le QR code. Un Éditeur invite pour la sienne.
- **Ajouter aussi à l'organisation** apparaît quand une personne à inviter n'en fait pas partie.
  La case est décochée.
- **QR code ou lien** affiche le QR code du rôle et de l'Organisation choisis, voir [Par QR
  code](#par-qr-code).

Entrée fait l'action principale, Échap ferme la fenêtre. Dans **Affecter** et **QR code ou
lien**, Échap revient à la liste. Le rôle, l'Organisation et la case reviennent à leur valeur de
départ à chaque ouverture.

Une Opération clôturée ne propose ni QR code ni **Affecter**. Ajouter et inviter restent
possibles, pour donner accès au Journal.

:::

### :icone[qr-code] Inviter par QR code {#par-qr-code}

Pour un groupe sur place : chacun scanne le code avec son téléphone.

1. Dans **Ajouter des personnes**, cliquez sur **QR code ou lien**.
2. Choisissez le **Rôle** des personnes qui scannent : Membre, Acteur, Observateur ou Éditeur.
3. Montrez le code en **Plein écran**, sortez-le avec **Imprimer**, ou envoyez-le avec **Copier
   le lien**.

[La fenêtre QR code ou lien : le code, Plein écran, Imprimer et Copier le lien, pour le rôle Membre](/img/captures/fr/coordination/qr-code.webp)

**Exemple.** Le code des Membres est imprimé et affiché à l'entrée du local de l'association.

:::details

Un QR code ne donne jamais le rôle Admin. Un Admin choisit aussi l'**Organisation** des arrivants
quand plusieurs Organisations participent. Pour un Éditeur, c'est la sienne. Cochez au besoin
**Ajouter aussi à l'organisation** : les arrivants deviennent aussi Membres de l'Organisation.

Un QR code actif avec les mêmes choix est réutilisé, sinon il est créé. Si quelqu'un le révoque
pendant qu'il est affiché, la fenêtre le dit et propose **Créer un nouveau QR code**.

La fenêtre affiche le code, avec le rôle et l'Organisation. **Copier le lien** copie la même
adresse, à envoyer par message. Dans l'onglet **Invitations et QR codes**, **Afficher** ouvre
l'écran **QR code prêt** : en dessous du code, l'encadré d'installation de l'App Terrain a son
propre lien et son QR code, derrière **Afficher le QR code**.

**Plein écran** montre le code seul, sur fond blanc, aussi grand que l'écran le permet. Échap ou
un clic le referme. **Imprimer** sort une page A4 avec le nom de l'opération, le code, le rôle et
l'Organisation, à afficher à l'entrée.

Chaque personne qui scanne :

- crée son compte sans mot de passe, ou se connecte au sien ;
- entre dans l'Opération dès qu'elle touche **Rejoindre** ;
- reçoit un Moyen temporaire à son nom, sauf si elle est déjà affectée à un Moyen. Si
  l'Organisation du QR code a une seule Équipe dans l'Opération, le Moyen y est rangé.
  Sinon il est **Sans équipe**.

Le QR code reste valable jusqu'à ce que vous le révoquiez ou que l'Opération soit clôturée. Il
n'a ni date d'expiration ni nombre maximal d'utilisations.

:::

### :icone[send] Inviter par e-mail {#par-e-mail}

Pour une personne précise, à l'avance : elle reçoit un lien valable 30 jours.

1. Dans **Ajouter des personnes**, saisissez l'adresse dans **Nom ou adresses e-mail**.
2. Choisissez le **Rôle**. Seul un Admin peut inviter un Admin.
3. Cochez au besoin **Ajouter aussi à l'organisation**.
4. Cliquez sur **Inviter**, sur la ligne de l'adresse.

[Une adresse saisie dans Ajouter des personnes, avec le bouton Inviter et la case Ajouter aussi à l'organisation](/img/captures/fr/coordination/inviter-par-e-mail.webp)

**Exemple.** lea.martin@example.org reçoit une invitation comme Membre.

:::details

Le lien de l'e-mail s'ouvre dans un navigateur, sur la page de l'invitation :

- sans compte, la personne saisit son **Nom complet** et un **Nouveau mot de passe** d'au moins
  8 caractères, puis **Activer mon compte**, puis **Se connecter** ;
- elle choisit **Accepter** ou **Refuser**. Rien ne change tant qu'elle n'a pas accepté.

Elle doit être connectée avec l'adresse invitée. L'invitation par e-mail ne crée pas de Moyen :
affectez-la ensuite, voir [Moyens et équipes](/equipe/moyens-et-equipes).

#### Accepter une invitation par e-mail {#accepter-une-invitation-par-e-mail}

Le lien de l'e-mail s'ouvre dans le navigateur, comme décrit plus haut. Dans l'App Terrain,
l'invitation apparaît aussi sur l'écran **Choisir une Opération**, sous **Invitations en
attente**, avec **Accepter** et **Refuser**. Ensuite, voir [Après avoir
rejoint](#après-avoir-rejoint).

Pour une Opération d'essai, **Accepter** montre d'abord les informations décrites dans [Avant de
rejoindre](#avant-de-rejoindre), avec **Signaler un usage abusif**. Rien n'est fait avant
**Rejoindre**.

Un compte créé par l'invitation n'a pas de mot de passe tant que vous ne l'avez pas activé dans
le navigateur. Dans l'app, connectez-vous alors avec **Lien magique**.

:::

::groupe[Suivre]

### :icone[list] Suivre les invitations {#suivre-les-invitations}

Les QR codes actifs et les invitations en attente, au même endroit.

1. Ouvrez **Paramètres › Participants**, onglet **Invitations et QR codes**.
2. Pour un QR code, cliquez sur **Afficher** ou **Révoquer**.
3. Pour une invitation, cliquez sur **Renvoyer** ou **Annuler**.

[L'onglet Invitations et QR codes : un QR code actif et une invitation en attente](/img/captures/fr/coordination/invitations-en-attente.webp)

**Exemple.** L'invitation de camille.roux@example.org attend toujours : **Renvoyer** lui redonne
30 jours.

:::details

L'onglet liste :

- les **QR codes actifs**, avec leur rôle, leur Organisation, leur auteur et le nombre de
  personnes arrivées par ce code. **Afficher** le montre à nouveau, **Révoquer** le coupe pour
  de bon. Un Éditeur ne voit que ceux de son Organisation.
- les **Invitations en attente** par e-mail. **Renvoyer** envoie l'e-mail à nouveau et redonne
  30 jours. **Annuler** coupe le lien reçu par e-mail, après confirmation.
- les **Liens de démonstration**, réservés aux Exercices, qui ne font entrer personne : voir
  [Rôles](/concepts/roles-visibilite#lien-public). Ils n'apparaissent que s'il y en a, ou pour
  l'Admin d'un Exercice.

Sans QR code actif ni invitation en attente, l'onglet affiche **Aucun QR code actif**.
**Créer un QR code** ouvre alors la fenêtre **Ajouter des personnes** sur son QR code.

Un Membre ou un Observateur voit les invitations en attente, sans **Renvoyer** ni **Annuler**.
Les QR codes actifs ne s'affichent que pour l'Admin et l'Éditeur.

:::

### :icone[building-complex] Inviter dans l'Organisation {#inviter-dans-lorganisation}

La personne entre dans l'Organisation elle-même, pas seulement dans une Opération.

1. Dans le menu de l'Organisation, ouvrez **Personnes**.
2. Cliquez sur **Inviter**.
3. Choisissez l'**Adresse e-mail** et le **Rôle** : Admin, Éditeur ou Membre.

[Le menu de l'Organisation, avec l'entrée Personnes sous Opérations](/img/captures/fr/coordination/liste-des-operations.webp)

**Exemple.** Bastien Oller est invité comme Éditeur de l'Association de Prévention des Massifs du
Diois.

:::details

Un Admin ou un Éditeur peut inviter, mais seul un Admin peut inviter un Admin.

L'onglet **Invitations en attente** montre la date d'envoi et d'expiration (30 jours), avec
**Renvoyer** et **Annuler l'invitation**.

:::

## Côté terrain

### :icone[qr-code] Rejoindre avec un QR code {#rejoindre-avec-un-qr-code}

Scannez le code avec l'appareil photo, puis touchez **Rejoindre**.

1. Scannez le QR code avec l'appareil photo du téléphone. L'App Terrain s'ouvre.
2. Sans l'app, installez-la depuis la page proposée, puis scannez à nouveau.
3. Sans session ouverte, saisissez votre **Nom** et votre **Email**, puis touchez **Recevoir un
   lien de connexion**.
4. Ouvrez l'e-mail sur le même téléphone et touchez le lien dans les 20 minutes.
5. Touchez **Rejoindre**, puis **Continuer**.

[Après le scan du QR code, la personne accepte de rejoindre l'opération et arrive sur la carte](/videos/app-terrain/rejoindre-par-qr-code.mp4 "12 secondes, sans son. La vidéo commence sur l'invitation : le scan du QR code ne s'y voit pas.")

**Exemple.** Gaël Morin scanne le code affiché à l'entrée et arrive sur la carte de « Veille du
massif, Glandasse ».

:::details

Sans l'app, une page propose de l'installer. Installez-la, puis ouvrez à nouveau le même lien ou
scannez à nouveau. Sans session ouverte, l'écran montre ce qui est décrit dans [Avant de
rejoindre](#avant-de-rejoindre). L'écran suivant, après le lien de connexion, montre les mêmes
informations.

Rien n'est fait avant **Rejoindre**. **Refuser** vous laisse en dehors.

[L'invitation à rejoindre Veille du massif, Glandasse : la position partagée, la pause possible, Rejoindre et Refuser](/img/captures/fr/terrain/rejoindre-une-operation.webp)

#### Avant de rejoindre {#avant-de-rejoindre}

Les deux écrans ouverts par le QR code montrent :

- le logo de l'Organisation qui invite, ou ses initiales, puis **« *Organisation* vous invite à
  rejoindre »** et le nom de l'Opération. Si le QR code n'a pas d'Organisation, c'est celle qui
  possède l'Opération ;
- **Votre position est partagée** : avec l'équipe de l'Opération, quand vous êtes affecté à un
  Moyen ;
- **Vous pouvez faire une pause** : le bouton est dans l'app, et votre position n'est alors plus
  envoyée.

Un Observateur ne partage pas sa position : ces deux points ne lui sont pas montrés.

Sur une Organisation d'essai, l'écran ajoute **Opération de 24 heures maximum** (le partage
s'arrête à la clôture) et le lien **Signaler un usage abusif**. Ce lien ouvre un e-mail vers
hello@faufil.org, avec l'identifiant de l'Opération et rien d'autre. Vous le lisez avant de
l'envoyer.

Si vous avez déjà un compte, le même écran vous envoie un lien de connexion : votre
nom n'est pas modifié.

#### Après avoir rejoint {#après-avoir-rejoint}

L'écran **Choisir une Opération** liste les **Opérations ouvertes**, puis les **Opérations en
préparation**. Une Opération ouverte affiche le temps écoulé depuis son début, une Opération en
préparation affiche **Non démarrée**. Les Opérations clôturées n'y sont pas. Si une seule
Opération est disponible, elle s'ouvre seule.

Avec un Moyen, l'app demande ensuite le **Partage de position**. Touchez **J'ai compris,
continuer**, puis accordez la position **Toujours**. Sans Moyen, l'onglet **Moi** propose
**Choisir un Moyen** si l'Opération le permet, sinon **Aucun Moyen affecté. Demandez au Coordinateur
de vous en affecter un.** Voir [Choisir son premier
Moyen](/equipe/moyens-et-equipes#choisir-son-premier-moyen).

Si vous refusez la position, l'app reste utilisable. Le bandeau **Localisation refusée** propose
**Autoriser**.

:::

## Sans réseau

- **Sans réseau, je ne peux pas rejoindre.** Rejoindre, accepter ou refuser demande du réseau.
  Rien n'est mis en attente. L'app affiche **« Aucune connexion au serveur pour l'instant.
  Réessayez une fois la Liaison rétablie. »** Réessayez quand le réseau revient.

## Limites et problèmes fréquents

- **« Ce lien n’est plus valide. Demandez-en un nouveau à votre Coordinateur. »** Le QR code a
  été révoqué, ou l'Opération est clôturée.
- **« Trop de tentatives. Patientez quelques minutes avant de réessayer. »** Un même QR code
  crée au plus 20 comptes par heure.
- **« Impossible de rejoindre l'Opération. Réessayez. »** Sur une Organisation d'essai, une
  Opération accepte 25 participants au plus. Les invitations par e-mail en attente et non
  expirées comptent aussi, les Observateurs ne comptent pas. Ce message ne précise pas la cause.
- **« Trop d'invitations envoyées. Réessayez demain, ou partagez le QR code. »** Une
  Organisation d'essai envoie au plus 50 e-mails d'invitation en 24 heures, 3 vers une même
  adresse, renvois compris. Le QR code n'a pas cette limite.
- **Le lien de connexion a expiré.** Il vaut 20 minutes. Recommencez depuis le QR code.
- **Scanner un QR code change votre rôle.** Si vous êtes déjà dans l'Opération, vous prenez le
  rôle du QR code, même s'il est plus faible.
- **Revenir à la connexion pendant l'inscription oublie l'invitation en cours.** Scannez à
  nouveau.
- **Un Éditeur d'une Organisation partenaire ne peut pas inviter par e-mail depuis Paramètres ›
  Participants.** L'invitation y part au nom de l'Organisation propriétaire. Depuis
  **Pilotage**, **Ajouter des personnes** invite au nom de la sienne.
- **Une adresse qui n'existe pas peut être acceptée par le serveur d'e-mails.** La ligne dit
  alors **Invitation envoyée** : rien ne permet de savoir que l'e-mail n'arrivera pas.
