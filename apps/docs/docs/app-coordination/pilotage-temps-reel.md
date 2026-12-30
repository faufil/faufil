---
sidebar_position: 5
title: Pilotage temps réel
icon: radar
description: Suivre les Moyens sur la carte, en direct.
share_description: "L'écran d'une opération : la carte des positions en direct et le panneau à côté."
---

# Pilotage temps réel

L'écran d'une Opération : la carte des positions en direct, et à côté d'elle le panneau de
l'onglet ouvert dans le menu de l'Opération.

[L'onglet Pilotage : les Moyens rangés par Équipe à gauche, leurs positions et leurs traces sur la carte à droite](/img/captures/fr/coordination/pilotage.webp "Chaque Moyen porte la couleur de son statut.")

## Avant et après l'ouverture

Tant que l'Opération est en préparation, un bandeau sous son nom rappelle que les positions du
terrain arriveront à l'ouverture. Un Admin y trouve **Ouvrir l'Opération**, qui demande une
confirmation. Si un autre Admin l'ouvre, le bandeau change en 30 secondes au plus.

Pendant l'heure qui suit l'ouverture, le bandeau compte les Moyens qui envoient leur position :
ceux qui ont au moins une personne ou une balise, et dont un téléphone ou une balise a envoyé une
position depuis l'ouverture. Un Moyen placé à la main ne compte pas. **Voir les autres** filtre
Pilotage sur les Moyens qui manquent, marqués « Sans position ». **Tout afficher** retire ce
filtre.

Le bandeau disparaît quand tous les Moyens envoient leur position, une heure après l'ouverture,
ou quand vous le fermez. Fermé, il ne revient pas dans ce navigateur pour cette Opération.

## La carte

Toutes les positions des Moyens de l'Opération, mises à jour en continu. Chaque Moyen porte la
**couleur de son statut** et laisse une **trace** de ses déplacements.

[Trois Moyens avancent sur la carte, l'un est centré, puis il arrive à son point](/videos/app-coordination/suivi-en-direct.mp4 "17 secondes, sans son.")

### Les piles de marqueurs

Quand plusieurs Moyens et POI se superposent, ils forment une **pile**.

:::reperes

- **Jusqu'à 8 éléments** Un **clic** les écarte en éventail, cliquables un par un. Un clic sur
  le fond referme la pile.
- **Au-delà de 8** La pile devient un **point unique portant son effectif**. Un clic zoome
  jusqu'à ce que le groupe se sépare.

:::

### Rechercher sur la carte

La loupe, à droite des boutons en haut à gauche de la carte, ouvre le champ de recherche. Les
résultats tiennent en deux sections. Choisir un résultat amène la carte jusqu'à lui et referme le
champ. Échap efface le texte, puis referme le champ.

:::reperes

- **Sur cette opération** Les Moyens et les POI, filtrés par nom. Ils passent avant les lieux.
- **Lieux** Les adresses, en priorité près de ce que vous regardez. Sur un lieu, **Ajouter en
  POI** crée un POI à cet endroit. Sans service d'adresses sur votre instance, cette section
  reste vide.

:::

### Choisir le fond de carte

Le bouton **Affichage de la carte**, en haut à gauche de la carte, ouvre un panneau qui propose
huit fonds : Rues, Sobre, Nuit, Satellite, Topo, Plan IGN, Ortho IGN et Humanitaire. Le panneau
reste ouvert quand vous déplacez la carte ou cliquez dessus, pour voir l'effet d'un réglage. Il se
ferme avec son bouton, la croix ou Échap.

[Les réglages de carte passent d'un fond à l'autre, jusqu'au Plan IGN](/videos/app-coordination/fonds-de-carte.mp4 "15 secondes, sans son.")

[Pilotage sur le fond Ortho IGN : la photo aérienne du Diois sous les Moyens, les POI et les trajets](/img/captures/fr/coordination/photo-aerienne.webp "Photo : IGN")

- Un fond marqué **En ligne** vient d'un service extérieur à votre instance.
- Le même panneau affiche ou non les noms des Moyens, les noms des POI et la position estimée,
  montre un équipage dispersé par une forme ou un point, et règle la durée et le lissage de la
  trainée.
- **Rétablir** remet tous ces réglages à leur valeur par défaut. Il ne touche pas à la 3D.
- Ces choix restent propres à votre navigateur.

### Voir le relief en 3D

Cliquez sur **3D**, à droite de la carte sous la boussole. Le bouton tourne le temps de charger
le relief, puis la carte s'incline sans changer de centre, de zoom ni d'orientation. Un second
clic pendant le chargement l'annule. Si le relief n'arrive pas en 5 secondes, la carte reste en
2D et affiche « Relief indisponible ».

- En 3D, deux boutons sous **3D** tournent la carte de 45° à gauche ou à droite. Le bouton du
  relief ouvre le curseur **Relief**, qui l'accentue de ×1 à ×3.
- La boussole remet le nord en haut et garde la 3D.
- En 2D, la carte reste à plat : le clic droit glissé la tourne sans l'incliner. En 3D, elle
  reste inclinée : aucun geste ne la remet à plat. Cliquez sur **3D** pour revenir en 2D.
- Sur téléphone, le bouton rond **3D** est au-dessus des autres boutons de la carte. La carte se
  tourne à deux doigts, et le curseur **Relief** se trouve dans **Affichage de la carte** tant que
  la carte est en 3D.

- Sur une pente, un clic en 3D tombe loin du point visé. Rien ne s'enregistre donc depuis la vue
  3D :
  - un outil de dessin (Zone, Périmètre, Objet de calque, image calée) remet la carte à plat le
    temps du dessin, puis la 3D revient ;
  - un Moyen ou un POI ne se déplace pas : le message qui s'affiche propose **Passer en 2D** ;
  - le clic droit sur la carte propose **Passer en 2D pour ajouter ici** au lieu de créer.
- Sélectionner, ouvrir une fiche, affecter un POI et écrire un message marchent comme en 2D.
- Chaque Moyen est un panneau planté à sa position exacte : un anneau au sol à la couleur de son
  statut, une tige, puis une étiquette avec l'icône de son Type et son nom. Une flèche posée au
  sol, contre l'anneau, montre son cap.
- Deux Moyens proches restent à leur place : l'étiquette du second monte d'un cran. Après quatre
  crans, elle ne garde que l'icône.
- Les badges se rangent sur le bord haut de l'étiquette. Une position ancienne met aussi
  l'anneau en pointillés, une Alerte entoure l'anneau d'ondes rouges.
- Noms masqués, l'étiquette ne montre que l'icône. Le nom revient au survol et à la sélection.
- Le relief vient de Mapterhorn, un service en ligne, ou du serveur de votre instance s'il le
  sert. Il n'est demandé qu'en 3D.
- La 3D et le relief choisis restent propres à votre navigateur.

### Lire un marqueur

Le marqueur d'un Moyen a la couleur de son statut. Son nom s'affiche à côté, dans une étiquette
bordée de la même couleur et précédée d'un point de cette couleur. Au-delà de 20 caractères, le
nom est coupé par « … ». Le nom complet s'affiche au survol du marqueur.

:::reperes[Des badges, chacun à une place fixe]

- **En haut à gauche** Les messages non lus du fil du Moyen, avec leur nombre (« 99+ » au-delà
  de 99). Le badge disparaît quand le fil est lu dans l'onglet Messages.
- **En haut à droite** Une position ancienne : un point orange à partir de 10 minutes, rouge à
  partir de 1 heure. Un Moyen **Indisponible** ou **Hors service** n'a jamais ce badge : son
  silence est attendu.
- **En bas à gauche** Une Sortie en solo en cours, avec l'icône de deux traces de pas. Blanc
  avant l'heure du prochain Check-in ou pendant une absence de réseau annoncée, orange pendant
  le délai de grâce.
- **En bas à gauche, à la place de la Sortie** Une Alerte ouverte, en rouge : SOS (icône de
  sirène), Check-in manqué, Immobilité ou Perte de signal (icône de triangle). Le signal reste
  quand l'Alerte est prise en charge et disparaît à sa clôture. Une batterie faible ne compte
  pas.

:::

Un point groupé (au-delà de 8 éléments superposés) ne porte pas ces badges. Il porte un
**signal rouge** dans son coin quand l'un de ses Moyens a une Alerte ouverte.

Le badge de Sortie en solo et le signal d'Alerte ne s'affichent que pour un Admin ou un Éditeur
de l'Opération. Dans le [Rejeu](/app-coordination/apres-operation), aucun badge ne s'affiche.

Un Moyen envoyé vers une destination sans itinéraire calculé est relié à elle par un **trait
bleu en pointillés**, en ligne droite : calcul en cours, itinéraire introuvable, service
d'itinéraires absent ou envoi sans itinéraire. Dès que l'itinéraire existe, seul l'itinéraire est
tracé. Le trait disparaît à l'arrivée.

### Sélectionner plusieurs moyens

Un clic sur un Moyen, sur la carte ou dans l'onglet Pilotage, l'ajoute à la sélection ou l'en
retire. **Échap** vide la sélection.

:::reperes[Pour en sélectionner beaucoup d'un coup]

- **Maj + clic** Sur un Moyen de la liste : tous les Moyens entre le dernier cliqué et
  celui-ci, dans l'ordre de la liste.
- **Maj + glisser** Sur la carte, trace un cadre. Au relâchement, les Moyens du cadre
  s'ajoutent. Ne marche pas pendant le tracé d'une Zone, du Périmètre ou d'un objet de calque.
- **Ctrl + A** (Cmd + A sur Mac) Après un clic dans la liste, tous les Moyens affichés.
- **La case d'une Équipe** Tous ses Moyens. Elle porte un tiret quand une partie seulement est
  sélectionnée. Un clic la sélectionne alors en entier.

:::

Maj + clic, Maj + glisser et Ctrl + A laissent de côté les Moyens masqués ou estompés par un
filtre.

## Sur un téléphone

Sous 768 pixels de large, le panneau de Pilotage, Points, Routage et Calques se place au-dessus de
la carte, à l'une de trois hauteurs :

- **en bas** : la poignée et le titre du panneau, le reste pour la carte ;
- **à mi-hauteur**, à l'ouverture ;
- **en plein écran**, sous l'en-tête.

Faites glisser le panneau par sa poignée ou par son titre. Relâché, il se place à la hauteur la plus
proche ; après un geste rapide, à la suivante. Un toucher sur la poignée passe aussi d'une hauteur à
l'autre. Le panneau garde sa hauteur quand vous changez d'onglet.

« Localiser » centre le Moyen ou le point dans la partie de la carte que le panneau laisse visible.
Si le panneau était en plein écran, il redescend à mi-hauteur.

### Utiliser la carte

Des boutons ronds se placent à droite, au-dessus du panneau :

- **3D**, en haut, incline la carte et montre le relief. Il est vert en 3D ; touchez-le de nouveau
  pour revenir en 2D ;
- **Affichage de la carte** et **Calques** s'ouvrent dans un panneau en bas de l'écran. La carte
  reste visible au-dessus, pour voir l'effet d'un autre fond ;
- **Centrer sur ma position** centre la carte sur votre téléphone, une fois la position autorisée dans le
  navigateur. Elle n'est ni enregistrée ni envoyée au serveur.

Zoomez et tournez la carte à deux doigts. En 2D, elle reste à plat. La boussole apparaît quand la
carte est tournée ou inclinée : touchez-la pour remettre le nord en haut, sans quitter la 3D.

La loupe de l'en-tête ouvre la recherche en plein écran : Moyens, POI et lieux. Choisir un résultat
ferme la recherche et centre la carte dessus.

Les noms des POI sont masqués par défaut. Le réglage « Noms des POI » les remet sur le téléphone,
sans changer l'affichage sur un ordinateur.

### Appui long

L'appui long remplace le clic droit, sur la carte, un Moyen, un POI ou une Zone. Le menu s'ouvre en
bas de l'écran, avec les mêmes entrées. Toucher un POI ouvre ce menu, précédé de son nom et de son
type.

### Un lien public

Un lien public ouvert sur un téléphone prend la même disposition : la carte derrière le panneau, et
en bas les onglets Pilotage, Points, Messages, Journal et Rejeu. Rien ne s'y modifie, comme sur un
ordinateur. Les Calques s'ouvrent par le bouton Calques de la carte.

## Les rubriques

:::reperes

- **Équipes** [Moyens et équipes](/equipe/moyens-et-equipes#côté-coordination),
  [Statuts et pause](/equipe/statuts-et-pause#côté-coordination)
- **Envoyer, router** [Envoyer un moyen](/pilotage/envoyer-un-moyen),
  [Routage et tournées](/pilotage/routage)
- **Messages** [Messages et notifications](/app-terrain/notifications#côté-coordination)
- **Carte** [Points d'intérêt (POI)](/carte/poi), [Zones](/carte/zones),
  [Calques et imports](/carte/calques)
- **Sécurité** [Alertes et responsables](/securite/alertes),
  [Partir en solo](/securite/partir-en-solo)
- **Journal** [Journal et export](/apres/journal-et-export)
- **Lecture seule** L'Observateur et le lien public, voir
  [Rôles](/concepts/roles-visibilite#lien-public)

:::
