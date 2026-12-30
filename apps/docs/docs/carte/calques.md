---
title: Calques et imports
sidebar_position: 3
icon: layers
description: Ajouter un cadastre, un fichier, une image.
pastilles: [App Coordination, Admin et Éditeur]
gestes: true
hide_table_of_contents: true
share_description: "Ajouter à la carte un cadastre, une photo aérienne, un dessin ou un fichier reçu d'un partenaire."
---

# Calques et imports

## À quoi ça sert

[L'onglet Calques : les réserves d'eau en disques bleus, plus foncés et plus grands selon leur volume](/img/captures/fr/coordination/calque-attribut.webp "Des réserves d'eau, plus foncées et plus grandes selon leur volume.")

Les calques ajoutent à la carte ce qui aide à lire le terrain : un cadastre, une photo aérienne,
des pistes, des secteurs dessinés, un fichier reçu d'un partenaire.

Ils servent de décor et de croquis. On ne peut pas y envoyer un Moyen, et les itinéraires ne les
évitent pas. Pour cela, créez un [POI](/carte/poi) ou une [Zone](/carte/zones), voir
[Convertir en POI ou en Zone](#convertir-en-poi-ou-en-zone).

:::cartes

- **Un calque** Un dossier de l'arbre. Il contient des objets, des sous-calques, des sources de
  tuiles et des images calées, à toute profondeur.
- **Un objet** Un point, une ligne ou un polygone, avec un nom, une description et des attributs.
- **Une source de tuiles** Une image affichée telle quelle : une photo aérienne, un cadastre, un
  fond de carte.

:::

Tous les participants de l'Opération voient l'arbre, Observateurs compris. Un Admin ou un Éditeur
de l'Opération, quelle que soit son Organisation, dessine, importe, range et supprime des calques
et des objets.

Ajouter, modifier ou supprimer une source de tuiles reste réservé à l'Admin. Une image calée ne se
supprime pas, voir [Caler une image](#caler-une-image).

## Activer

Les calques n'ont rien à activer. Deux sources les alimentent avant l'Opération.

- **Les calques de référence de l'Organisation.** Un Admin d'Organisation les prépare dans le menu
  de l'Organisation, **Modèles des opérations › Calques de référence**, avec **Ajouter un
  calque**.

  Il donne un **Nom**, un **Gabarit d'URL des tuiles**, l'**Adresse de la légende**,
  l'**Attribution** et l'**Opacité par défaut**.

  Chaque nouvelle Opération en reçoit une copie à sa création, rangée à la racine de l'arbre et
  affichée pour tout le monde.

  Ensuite, la copie et le modèle sont indépendants : modifier l'un ne change pas l'autre, et les
  Opérations déjà créées gardent leur copie.

- **Le Périmètre de l'Opération.** Il est facultatif. Le catalogue range en premier les sources
  qui le couvrent. Une source OpenStreetMap ne se lit que dans le Périmètre.

  L'assistant d'import le compare à l'emprise du fichier. Voir
  [Hors ligne](/carte/hors-ligne#activer).

Seules les sources de tuiles sont copiées depuis l'Organisation. Les calques, les objets dessinés
et les imports se créent dans chaque Opération.

## Côté coordination

Tout tient dans un seul arbre, dans l'onglet **Calques** de l'App Coordination.

::groupe[Afficher]

### :icone[eye] Afficher ou masquer {#ce-qui-saffiche--la-case-et-lœil}

La case montre ou cache une ligne sur votre carte seulement. L'œil règle ce que les autres voient
en arrivant.

1. Ouvrez l'onglet **Calques**.
2. Cochez ou décochez la case d'un calque, d'une source ou d'un objet.
3. Pour tout le monde, cliquez sur l'œil : **Afficher par défaut pour les utilisateurs** ou
   **Masquer par défaut pour les utilisateurs**.

[Des calques sont affichés et masqués, puis les réglages de l'un d'eux sont ouverts](/videos/app-coordination/calques.mp4 "14 secondes, sans son.")

**Exemple.** Vous décochez « Tour en 4x4 » : le circuit disparaît de votre carte, pas de celle des
autres.

:::details

#### L'arbre des calques {#larbre-des-calques}

L'onglet **Calques** du rail liste l'arbre. Chaque ligne indique le nombre d'objets et de sources
qu'elle contient, sous-calques compris. **Chercher un calque ou un objet** filtre par nom, sans
tenir compte des majuscules ni des accents, et déplie le chemin jusqu'à chaque résultat.

Cliquer sur un calque ou un objet cadre la carte dessus. Cliquer sur un objet de la carte le
sélectionne et déplie l'arbre jusqu'à lui.

Sur la carte, un objet de calque ne ressemble pas à un POI : un carré à liseré blanc pour un
point, un trait à liseré blanc pour une ligne, une surface teintée pour un polygone.

Le bouton **Calques** de la carte replie ou déplie le panneau quand l'onglet est ouvert. Depuis un
autre onglet, il ouvre une fenêtre avec le même arbre, les cases et les légendes, et un lien
**Ouvrir l'onglet**.

#### La case, l'œil, l'opacité et la légende

- **La case** affiche ou masque la ligne sur votre carte, et sur la vôtre seulement. Le navigateur
  retient ce choix pour cette Opération. Une ligne ne s'affiche que si elle et tous ses calques
  parents sont cochés. Recocher un calque remet ses sous-éléments comme ils étaient. Une case à
  tiret signale un calque dont une partie est masquée. **Revenir à l'affichage par défaut**, dans
  le menu **⋯** en haut du panneau, efface vos choix.
- **L'œil**, visible d'un Admin ou d'un Éditeur sur les calques et les sources, règle ce que les
  autres voient en arrivant. Le même réglage s'appelle **Affiché pour tout le monde** dans les
  réglages du calque. Un nouvel import est affiché pour tout le monde.
- **L'opacité** d'une source de tuiles ou d'une image calée se règle avec le curseur qui apparaît
  sous la ligne sélectionnée, de 10 à 100 %. Ce réglage reste sur votre poste.
- **La légende** : quand une source en publie une (densité de population, précipitations…), le
  bouton **Légende** sous le curseur d'opacité déplie l'image qui explique les couleurs. La
  fenêtre du bouton **Calques** la montre sous chaque source.

#### Sur le lien public {#sur-le-lien-public}

Le [lien public](/concepts/roles-visibilite#lien-public) montre les calques et les sources
affichés par défaut, avec leurs objets, leurs images calées et leurs calques liés. L'encadré
**Calques** sur la carte donne le nom et la couleur de chaque calque, la légende d'un calque dont
le style suit un attribut, et le bouton **Légende** d'une source qui en publie une. Le visiteur ne
coche rien et ne règle rien. Sur un téléphone, seule la carte s'affiche.

Un calque masqué par défaut n'est pas envoyé au navigateur du visiteur, ni rien de ce qu'il
contient. Son nom n'apparaît pas non plus dans le Journal du visiteur. Masquez avec l'œil ce que
le visiteur ne doit pas voir.

:::

### :icone[list-tree] Ranger l'arbre {#ranger-larbre}

Glissez une ligne par sa poignée, ou passez par le menu **⋯**.

1. Glissez la ligne par sa poignée. Un trait montre où elle tombera.
2. Ou ouvrez le menu **⋯** de la ligne et choisissez **Déplacer vers…**.
3. Choisissez le calque qui la reçoit, ou **Racine**.

[L'arbre des calques : Circuits de veille, Tour en 4x4 et Réserves d'eau, avec leurs poignées et leurs menus](/img/captures/fr/coordination/calques-arbre.webp)

**Exemple.** Vous glissez « Col des Caux » de « Circuits de veille » vers « Tour en 4x4 ».

:::details

Un calque replié s'ouvre après une demi-seconde de survol. Au clavier, Maj + flèche haut ou bas
échange la ligne avec sa voisine. Un calque ne peut pas entrer dans l'un de ses sous-calques, et
un objet ne peut pas aller à la racine ni dans un calque lié.

Le menu **⋯** d'un calque propose aussi **Renommer**, **Réglages et style**, **Dessiner**,
**Nouveau sous-calque** et **Supprimer**. La suppression dit d'abord combien de sous-calques,
d'objets et de fonds d'image partent avec le calque. Elle est définitive.

Le menu **Ajouter**, en haut du panneau, crée un **Nouveau calque**, ouvre le catalogue
(**Ajouter depuis le catalogue**) ou lance un tracé.

#### Ce que garde le Journal {#ce-que-garde-le-journal}

Le Journal garde la création, le déplacement et la suppression d'un calque (avec le décompte de ce
qu'il contenait), la conversion d'un objet, chaque import réussi, chaque export GeoJSON et chaque
actualisation d'un calque lié. Tracer, modifier ou supprimer un objet, renommer un calque ou
changer son style n'y figurent pas.

:::

### :icone[palette] Régler le style {#régler-le-style-dun-calque}

La couleur, l'opacité, la taille et l'icône peuvent suivre un attribut du fichier. La carte
montre le résultat avant l'enregistrement.

1. Ouvrez le menu **⋯** du calque, puis **Réglages et style**.
2. Réglez ce qui suit.
3. Cliquez sur **Enregistrer**, ou sur **Annuler** pour garder le style enregistré.

:::reperes

- **Couleur** Huit teintes, ou celle du calque parent. Fixe, ou selon un attribut.
- **Opacité du remplissage** De 0 à 100 %. Fixe, ou selon un attribut.
- **Épaisseur du trait** De 1 à 20 px.
- **Taille des points** Fixe, ou proportionnelle à un nombre.
- **Icône** Aucune, la même partout, ou selon un attribut.
- **Étiquette** Aucune, le nom de l'objet ou un attribut.

:::

[Les réglages du calque Circuits de veille : nom, étiquette, couleur, opacité, épaisseur du trait](/img/captures/fr/coordination/style-de-calque.webp)

**Exemple.** Les « Réserves d'eau » prennent une couleur et une taille selon leur volume, de 10 à
120 m³.

:::details

**Réglages et style** ouvre **Réglages de « nom du calque »** :

- **Nom** ;
- **Étiquette** : aucune, le nom de l'objet ou un attribut, écrit en permanence sur la carte, ou,
  pour un sous-calque, **Suivre le parent**. Les étiquettes qui se chevauchent sont masquées et
  reviennent en zoomant ;
- **Couleur** : huit teintes (violet, ocre, vert d'eau, prune, graphite, vert forêt, olive,
  mauve), ou celle du calque parent ;
- **Opacité du remplissage**, de 0 à 100 %, et **Épaisseur du trait**, de 1 à 20 px ;
- **Affiché pour tout le monde**.

Un sous-calque et ses objets prennent le style de leur calque parent tant qu'ils n'en ont pas un à
eux.

#### Selon un attribut texte

La couleur et l'opacité se règlent séparément, chacune en **Fixe** ou **Selon un attribut**.
Selon un attribut texte, chaque valeur reçoit sa couleur (ou son opacité) : les huit valeurs les
plus fréquentes ont leur ligne, avec le nombre d'objets, et les autres vont dans **Autres**.
Cliquez sur une couleur pour la changer ; le rouge et le bleu ne sont jamais donnés d'office.

Les classes sont enregistrées avec le style : une valeur apparue plus tard tombe dans **Autres**
jusqu'à ce que vous cliquiez sur **Recalculer**, qui garde les couleurs déjà choisies. Un objet
sans valeur prend la couleur fixe du calque, et une couleur posée sur l'objet lui-même l'emporte
toujours. Pour un calque lié, les valeurs viennent du fichier converti ; s'il en compte trop,
**Trop de valeurs** s'affiche et seules les valeurs connues ont leur classe.

#### Paliers et dégradé pour un attribut nombre

Selon un attribut nombre, le calque propose des **Paliers** (par défaut) ou un **Dégradé
continu**. Les paliers ont le même nombre d'objets chacun, cinq par défaut, de 2 à 9 au choix :
une valeur très éloignée des autres ne les écrase pas. Chaque ligne montre la couleur, les bornes
et le nombre d'objets ; changez une borne en tapant une autre valeur. Avec moins de valeurs
différentes que de paliers, il y a moins de paliers.

Le dégradé continu va du clair au foncé entre un minimum et un maximum que vous pouvez changer ;
au-delà, l'objet prend la couleur de la borne. Choisissez le dégradé : violet, ocre, vert d'eau,
puis bleu et rouge. Pour l'opacité, les paliers et le dégradé vont d'un pourcentage à un autre.

Comme les classes, les bornes sont enregistrées avec le style et **Recalculer** les refait. Pour
un calque lié, le serveur calcule les paliers à la conversion et à chaque **Actualiser**. Un
calque lié dont les paliers n'ont pas encore été calculés ne propose que le dégradé continu :
**Actualiser** les calcule.

#### Taille des points

**Taille des points** n'apparaît que si le calque ou ses sous-calques ont des points. En
**Fixe**, un point est un petit carré (un petit rond pour un calque lié). **Selon un attribut**
propose les attributs nombre, avec leur plus petite et leur plus grande valeur : chaque point
devient un disque dont la surface suit la valeur. Une valeur quatre fois plus grande donne une
surface quatre fois plus grande, et un rayon deux fois plus grand.

Le rayon va de 5 à 22 px par défaut, 40 px au plus ; changez les deux dans **Rayon de … à …**. La
plus grande valeur prend le grand rayon et est enregistrée avec le style : **Recalculer** la
relit. Un objet sans valeur, ou avec une valeur négative, prend le petit rayon. La taille ne
change pas avec le zoom. Les grands disques passent sous les petits, et un clic sur un petit
point posé sur un grand sélectionne le petit. La taille se combine avec la couleur et
l'étiquette, et vaut aussi pour un calque lié.

#### Icône

**Icône** n'apparaît, elle aussi, que si le calque ou ses sous-calques ont des points. Par
défaut : **Aucune**. **Fixe** donne la même icône à tous les points. **Selon un attribut** propose
les attributs texte et reprend les classes de la couleur : les huit valeurs les plus fréquentes,
puis **Autres**. Aucune classe n'a d'icône au départ : cliquez la case vide devant une valeur
pour en choisir une. Une valeur sans icône garde le point simple.

Le point qui a une icône devient un disque de sa couleur, l'icône en blanc au centre, sans forme
d'épingle : il ne se confond pas avec un POI. Avec **Taille des points** selon un attribut, un
disque trop petit pour lire l'icône la perd et garde sa couleur. L'icône apparaît aussi devant
l'objet dans la liste du calque, se combine avec la couleur, la taille et l'étiquette, et vaut
pour un calque lié.

#### La légende {#la-légende}

Un calque dont la couleur, l'opacité, la taille ou l'icône suit un attribut montre sa légende
sous son nom quand vous le dépliez, dans l'onglet **Calques** comme dans la fenêtre du bouton
**Calques** de la carte. Un calque lié, qui n'a rien à déplier, la montre directement.

La légende reprend le nom de l'attribut, puis ses classes (couleur, icône), ses paliers, la barre
du dégradé avec ses deux bornes, ou trois disques de référence pour la taille. Chaque couleur est
écrite en toutes lettres à côté de sa pastille. **Autres** et **Sans valeur** n'apparaissent que
si un objet est concerné ; sur un calque lié, **Sans valeur** n'apparaît pas, faute de pouvoir
compter ces objets. Quand la couleur et l'icône suivent le même attribut, la légende n'en fait
qu'une liste. Elle change dès que vous enregistrez le style. Un sous-calque qui suit le style de
son parent ne la répète pas.

#### Pendant le réglage

La carte montre le style choisi avant **Enregistrer**, sur votre poste seulement. Le reste de la
carte passe en transparence, sauf un Moyen en Alerte, et reste cliquable. **Annuler** remet le
style enregistré. Tracer un objet ou modifier sa forme atténue la carte de la même façon.

:::

::groupe[Dessiner]

### :icone[pencil] Dessiner un objet {#dessiner-un-objet}

Un point, une ligne ou un polygone, tracé à la main dans un calque.

1. Dans la barre au-dessus de la carte, choisissez **Point**, **Ligne** ou **Polygone**.
2. Cliquez pour poser chaque sommet.
3. Double-cliquez ou appuyez sur Entrée pour terminer. Échap abandonne.

[Une ligne est dessinée point par point dans un calque, puis nommée](/videos/app-coordination/dessiner-un-objet.mp4 "14 secondes, sans son.")

**Exemple.** Vous tracez le circuit « Croix de Justin » dans le calque « Circuits de veille ».

:::details

La barre apparaît quand l'onglet **Calques** est ouvert. Deux autres chemins proposent aussi
**Point**, **Ligne** et **Polygone** :

- le menu **Ajouter** du panneau (**Dessiner un point**, **Dessiner une ligne**, **Dessiner un
  polygone**) ;
- **Dessiner** dans le menu **⋯** d'un calque, pour tracer directement dedans.

Le bandeau du panneau rappelle le calque de destination, avec un lien **Changer** : celui choisi
par **Changer**, sinon le calque sélectionné dans l'arbre, sinon celui de l'objet sélectionné.
Sans destination, le premier tracé crée un calque « Sans titre » à la racine.

- **Annuler le dernier sommet** (ou Ctrl + Z) retire le dernier sommet posé.
- Un polygone affiche sa surface approximative en hectares.
- Un polygone dont deux côtés se croisent est refusé : retracez-le sans croisement.

L'objet enregistré s'appelle « Nouveau point », « Nouvelle ligne » ou « Nouveau polygone », et sa
fiche s'ouvre.

#### La fiche d'un objet {#la-fiche-dun-objet}

Cliquer sur un objet, dans l'arbre ou sur la carte, ouvre sa fiche : son type, sa surface pour un
polygone, son calque, puis :

- **Nom** et **Description** ;
- **Style** : hérité du calque, ou personnalisé avec **Personnaliser**. **Revenir au style du
  calque** annule la personnalisation ;
- **Attributs** : des paires nom et valeur. Ceux d'un fichier importé y figurent. **Ajouter un
  attribut** en crée un ;
- l'auteur et la date du tracé.

Chaque champ s'enregistre quand vous le quittez. Pour changer l'objet de calque, utilisez
**Déplacer vers…** ou glissez sa ligne dans l'arbre.

Si quelqu'un d'autre a enregistré le même nom, la même description ou les mêmes attributs pendant
que vous les modifiiez, votre version remplace la sienne. Un message vous prévient, et **Voir sa
version** montre ce que vous avez remplacé, avec **Remettre sa version**.

**Modifier la forme** permet de déplacer l'objet entier et, pour une ligne ou un polygone, de
déplacer un sommet, d'en ajouter un en cliquant le milieu d'un côté, ou d'en retirer un.
**Confirmer** enregistre, **Annuler** ou Échap garde la forme d'origine.

**Supprimer**, dans la fiche ou le menu **⋯** de l'objet, l'efface après confirmation.

Un Membre ou un Observateur voit la fiche en lecture seule.

:::

### :icone[map-pin] Convertir en POI ou en Zone {#convertir-en-poi-ou-en-zone}

Un point devient un POI, un polygone une Zone : on peut alors y envoyer un Moyen. Une Zone
Interdite ou un POI Dangereux fait aussi dévier les itinéraires.

1. Ouvrez la fiche de l'objet, ou son menu **⋯**.
2. Cliquez sur **Convertir en POI** ou **Convertir en Zone**.
3. Choisissez un Type, puis cliquez sur **Convertir**.

[La fenêtre Convertir en POI pour Die nord, avec le Type Point d'eau](/img/captures/fr/coordination/convertir-en-poi.webp)

**Exemple.** La réserve « Die nord » devient un POI de Type Point d'eau, visible sur l'App
Terrain.

:::details

La carte se cadre sur le POI ou la Zone créé.

- Le POI ou la Zone ne reprend que le nom de l'objet. La description et les attributs sont
  recopiés dans le Journal, pas dans le POI ou la Zone.
- L'objet quitte son calque. La conversion ne s'annule pas.
- Une ligne ne se convertit pas.

Une Zone Interdite ou un POI dangereux issus d'une conversion dévient aussitôt les itinéraires en
cours, voir [Zones](/carte/zones#effet-sur-les-itinéraires).

:::

::groupe[Importer et exporter]

### :icone[library] Ajouter depuis le catalogue {#ajouter-depuis-le-catalogue}

Plusieurs milliers de sources prêtes : photo aérienne, relief, cadastre, hydrographie, risques.

1. Cliquez sur **Ajouter › Ajouter depuis le catalogue**.
2. Cherchez une source, ou choisissez une catégorie.
3. Cliquez sur **Ajouter** sur sa carte.

[La fenêtre Ajouter un calque : les catégories à gauche, les sources trouvées pour « mobile » à droite](/img/captures/fr/coordination/catalogue-de-calques.webp)

**Exemple.** Vous cherchez « mobile » et ajoutez la couverture 4G d'un opérateur, pour savoir où
le réseau passe.

:::details

**Ajouter › Ajouter depuis le catalogue** ouvre **Ajouter un calque** : plusieurs milliers de
sources rangées par catégorie (photo aérienne, fond de carte, relief, cadastre et limites,
hydrographie, transport, risques…). Chaque carte donne le nom, la catégorie, le fournisseur, la
couverture et la licence, et ce que la source devient :

- **Tuiles** : une image affichée telle quelle (XYZ, TMS, WMTS, WMS, service d'images ArcGIS).
  **Ajouter** la place dans l'arbre et la fenêtre reste ouverte. Une source déjà présente est
  marquée **Déjà ajouté**.
- **Objets** : des données lues par le serveur. **Ajouter** ouvre l'assistant d'import déjà
  rempli. Une source OpenStreetMap ne lit que le Périmètre et demande qu'il soit défini.

**Couverture mobile.** Chercher « couverture » ou « Arcep » donne la couverture 4G publiée par
l'Arcep, une source par opérateur : Orange, SFR, Bouygues Telecom et Free Mobile, en métropole.
C'est une source **Objets** : l'assistant d'import n'affiche que son **Nom**, sa **Source** et sa
**Taille**, de 140 à 180 Mo. Le fichier est copié tel quel sur le serveur et devient un
[calque lié](#calques-liés), en lecture seule. **Actualiser** le télécharge à nouveau depuis son adresse.

La recherche ignore les accents. Dans une Opération qui a un Périmètre, les sources qui le
couvrent passent en premier. **Dans**, en haut de la fenêtre, choisit le calque qui reçoit la
source. Le catalogue est livré avec l'application : chercher ne contacte aucun service externe.
En bas, **Importer un fichier** ouvre l'assistant d'import, et **Adresse de tuiles
personnalisée** permet de saisir une source absente du catalogue.

Un Admin voit tout le catalogue. Un Éditeur n'y trouve que les sources **Objets**, sans l'adresse
personnalisée. Dans les Calques de référence de l'Organisation, la fenêtre ne propose que des
tuiles.

Le menu **⋯** d'une source de tuiles propose **Modifier la source** (nom, adresse, légende,
attribution, opacité) et **Supprimer**, à l'Admin de l'Opération seulement.

:::

### :icone[upload] Importer un fichier ou une adresse {#importer-un-fichier-ou-une-adresse}

GeoJSON, KML, GPX, GeoPackage ou shapefile zippé, de 200 Mo au plus, ou l'adresse d'une source.

1. **Fichier.** Cliquez sur **Importer**, puis déposez le fichier ou saisissez l'adresse.
2. **Contenu.** Vérifiez le nombre d'objets, les attributs et l'emprise sur la petite carte.
3. **Destination.** Des objets dans un calque, ou des POI et des Zones.

[Un fichier est choisi, vérifié, puis ajouté à la carte comme calque](/videos/app-coordination/importer-un-fichier.mp4 "12 secondes, sans son.")

**Exemple.** Un partenaire envoie les réserves d'eau en GeoJSON : elles arrivent dans le calque
« Réserves d'eau », avec leur volume.

Au-delà de 2 000 objets, la source devient un [calque lié](#calques-liés), en lecture seule.

:::details

**Importer**, en haut de l'onglet, ouvre **Importer un fichier**, en trois étapes. Il est réservé
à un Admin ou un Éditeur de l'Opération.

1. **Fichier** : déposez un fichier GeoJSON, KML, GPX, GeoPackage ou shapefile zippé, de 200 Mo
   au plus. Une image PNG ou JPG ouvre le calage, voir [Caler une image](#caler-une-image). Ou
   saisissez une **Adresse d'une source**, choisissez le **Format** (GeoJSON, WFS, Overpass,
   ArcGIS FeatureServer, VRT, GPX, GeoPackage, Zip) et touchez **Lire cette adresse**.
   - Un GPX, d'une montre ou d'un GPS de randonnée, donne ses points de passage en points, ses
     itinéraires et ses traces en lignes, avec leur nom et leur description. Les heures de
     passage et l'altitude ne sont pas gardées, car le calque est vu de toute l'Opération. Une
     trace coupée donne une ligne par morceau. Une trace de plus de 5 000 points est allégée à
     5 000 points, en gardant sa forme.
   - Faufil devine le format d'après l'adresse quand il le peut. Pour un WFS, il liste les
     couches du serveur, à filtrer par nom. Les versions 1.0, 1.1 et 2.0 sont lues.
   - Seules les adresses publiques sur Internet sont acceptées. Une adresse qui mène à un réseau
     privé est refusée (**Adresse refusée**) : exportez la donnée en fichier et importez le
     fichier.
   - Si la source ne répond pas, un message dit pourquoi : **Serveur injoignable**, **Couche
     inconnue**, **Format de sortie non pris en charge**, **Réponse vide**, **La source ne répond
     pas**.
2. **Contenu** : le nombre de points, de lignes et de polygones, les attributs, le système de
   coordonnées reconnu (la conversion est automatique) et une petite carte de l'emprise, avec le
   Périmètre en cadre noir. Les objets à la géométrie invalide sont annoncés et ignorés. Un objet
   en plusieurs parties compte pour autant d'objets.
3. **Destination** :
   - **Des objets dans un calque**, par défaut : **Nom du calque**, **Ranger dans** et
     **Couleur**. Les objets sont modifiables et gardent tous les attributs du fichier.
   - **Des POI et des Zones** : pour un fichier ou une adresse de 2 000 objets au plus, avec au
     moins un point ou un polygone. Les objets sont ceux que le serveur a lus, déjà convertis :
     un polygone en plusieurs parties donne une Zone par partie, et seuls ceux du Périmètre
     partent si **Ne garder que les objets du Périmètre de l'Opération** est coché. Le nom d'un POI vient de
     l'attribut `name`, `nom`, `title`, `titre`, `label` ou `libelle`. L'assistant de lot
     d'import fait correspondre un attribut aux Types de POI, ou donne à tous les points le Type
     choisi sous **Aucune correspondance**, et donne un Type de zone à tous les polygones. Les
     lignes sont ignorées. Le nom du lot reprend celui du calque proposé. **Retour** ramène à
     l'étape **Destination**, sans relire la source. Le lot se retrouve dans l'onglet **Points
     d'intérêt**, section **Lots importés**, où on peut l'archiver ou le supprimer.

     Quand l'option est grisée, sa raison s'affiche : plus de 2 000 objets, une source qui ne
     contient que des lignes, ou un fichier PMTiles, qui ne s'ajoute qu'en calque.

#### Calques liés {#calques-liés}

Au-delà de 2 000 objets, la source devient un **calque lié**, en lecture seule : le serveur en
prépare une version légère pour la carte (**Créer le calque lié**). La destination POI et Zones
est grisée. Quand ne garder que les objets qui touchent le Périmètre suffit à revenir à
2 000 ou moins, un lien **Ne garder que les objets du Périmètre de l'Opération** le propose : les
objets sont alors copiés dans un calque ordinaire et modifiables, ou deviennent des POI et des
Zones.

Dans l'arbre, un calque lié porte le badge **lecture seule** et son état : conversion en cours,
échec, ou nombre d'objets. La carte reste utilisable pendant la conversion. Cliquer sur un objet
d'un calque lié ouvre une bulle avec ses attributs.

La fiche d'un calque lié donne la **Source**, la date de mise à jour (**Mis à jour**), la
**Taille** et l'auteur (**Ajouté par**).

- **Actualiser** relance la conversion : depuis la même adresse, ou avec un nouveau fichier du
  même format pour un calque venu d'un fichier. En cas d'échec, le message d'erreur s'affiche
  dans la fiche.
- **Retirer** supprime le calque après confirmation.

On ne dessine pas dans un calque lié.

:::

### :icone[image] Caler une image {#caler-une-image}

Un plan de site ou une carte scannée, posé sur la carte au bon endroit.

1. Cliquez sur **Importer**, puis déposez une image PNG ou JPG de 20 Mo au plus.
2. Glissez l'image, tirez un coin pour la mettre à l'échelle, tournez-la avec la poignée ronde.
3. Donnez-lui un **Nom**, choisissez **Ranger dans**, puis cliquez sur **Valider le calage**.

[Une photo aérienne de l'IGN est posée sur la carte, agrandie, puis enregistrée](/videos/app-coordination/caler-une-image.mp4 "15 secondes, sans son. Photo : IGN.")

**Exemple.** Le plan du Local de l'association, scanné, est calé sur les rues de Die.

:::details

Le panneau **Caler une image** s'ouvre et l'image apparaît au centre de la carte, à moitié
transparente :

- glissez-la pour la poser à peu près au bon endroit ;
- tirez un coin pour l'agrandir ou la réduire, le coin opposé ne bouge pas ;
- tournez-la avec la poignée ronde au-dessus ;
- baissez l'**Opacité** pour aligner les routes et les rives sur la carte.

**Recommencer** la replace au centre de la vue. L'image est enregistrée sur le serveur sans ses
métadonnées (une photo prise au téléphone y perd sa position GPS), et tous les participants la
voient au même endroit. Au-delà de 8 192 pixels de côté, elle est réduite à cette taille. Au-delà
de 100 mégapixels, elle est refusée.

L'image suit la case et l'œil comme une source de tuiles, et son opacité se règle de la même
façon. Pour la déplacer plus tard, choisissez **Re-caler** dans le menu **⋯** de sa ligne ;
**Recommencer** la remet alors là où elle était.

Caler une image est réservé à un Admin ou un Éditeur de l'Opération. Le Journal l'inscrit comme
un import.

Une image calée ne se retire pas de l'arbre : son menu **⋯** n'a pas de **Supprimer**, pour
l'Admin non plus. Masquez-la avec l'œil, ou rangez-la dans un calque que vous masquez.

:::

### :icone[download] Exporter en GeoJSON {#exporter-en-geojson}

Les objets d'un calque et de ses sous-calques, dans un fichier à ouvrir dans QGIS ou à
réimporter.

1. Ouvrez le menu **⋯** du calque, puis **Exporter en GeoJSON**.
2. Gardez ou changez le **Nom du fichier**.
3. Cliquez sur **Exporter**.

[La fenêtre Exporter « Circuits de veille » : 3 lignes, le nom du fichier proposé](/img/captures/fr/coordination/exporter-un-calque.webp)

**Exemple.** « Circuits de veille » donne le fichier `circuits-de-veille-2026-12-24.geojson`, avec
ses 3 lignes.

:::details

L'export est proposé à un Admin ou un Éditeur. Le fichier contient tous les objets du calque et
de ses sous-calques, avec :

- leurs attributs ;
- leur style tel qu'affiché (`faufil_couleur`, `faufil_epaisseur`, `faufil_opacite`) ;
- leur nom et leur description (`faufil_nom`, `faufil_description`) ;
- leur chemin dans l'arbre (`faufil_calque`, par exemple « Comptage Wetlands / Secteurs de
  comptage »), pour filtrer ou styler dans QGIS.

Les images calées, les fonds de tuiles et les calques liés ne sont pas inclus : le dialogue le
rappelle avant l'export. Le nom de fichier proposé reprend le nom du calque et la date du jour ;
vous pouvez le changer. Le fichier est produit dans votre navigateur.

Réimporté avec **Importer**, ce fichier redonne les mêmes objets, dans les mêmes sous-calques,
avec le même nom, la même description et le même style. Un fichier exporté avant le 24 décembre
2026 porte des attributs `navis_*` à la place et se réimporte de la même façon.

:::

### :icone[smartphone] Sur un téléphone {#sur-un-téléphone}

Sous 768 pixels de large, l'onglet **Calques** s'ouvre depuis **Plus**. Le panneau sous la carte
liste les calques avec leur case, leur couleur et ce qu'ils contiennent, par exemple « 3 lignes ».

- La flèche à droite d'un calque montre ses objets et ses sous-calques.
- Le menu **⋯** d'un calque ou d'un objet a les mêmes entrées que sur un ordinateur. **Monter**,
  **Descendre** et **Déplacer vers…** remplacent le glisser-déposer, **Masquer par défaut pour les
  utilisateurs** remplace l'œil.
- **Réglages et style** prend la place de l'arbre, et le panneau monte en plein écran.

Pour dessiner une ligne :

1. Touchez **Ajouter**, puis **Dessiner une ligne**.
2. Touchez la carte à chaque sommet.
3. Touchez **Terminer**.

[Sur un téléphone, le panneau Calques : Circuits de veille et ses trois lignes, son menu ⋯ ouvert sur Monter et Descendre](/img/captures/fr/coordination/calques-sur-telephone.webp "Carte : IGN")

**Exemple.** « Circuits de veille » coché, « 3 lignes » sous son nom, et son menu **⋯** ouvert sur
**Monter**.

:::details

- Un point se place d'une seule touche. Une ligne demande deux sommets avant **Terminer**, un
  polygone trois. **Annuler** abandonne le tracé.
- **Ajouter** contient aussi **Importer un fichier**, **Ajouter depuis le catalogue** et **Nouveau
  calque**. Le fichier se choisit sur le téléphone. L'import, l'export et le catalogue s'ouvrent en
  plein écran.
- La loupe, à côté du titre, ouvre la recherche.
- Une image se déplace à la souris. Sur un téléphone, **Enregistrer, finir sur un écran plus
  large** l'enregistre à sa place actuelle, et **Re-caler** la met en place depuis un ordinateur.
- Un Observateur n'a ni **Ajouter** ni menu **⋯** : il garde la case.

:::

## Côté terrain

Les calques ne s'affichent pas dans l'App Terrain. Pour qu'une information du calque serve sur le
terrain, [convertissez l'objet en POI ou en Zone](#convertir-en-poi-ou-en-zone).

## Limites et problèmes fréquents

- **Un calque lié ne s'exporte pas.** Son menu **⋯** n'a pas **Exporter en GeoJSON**, et le
  bouton **Exporter** de sa fiche est grisé.
- **L'épaisseur du trait ne dépend pas d'un attribut.** La couleur, l'opacité, la taille
  des points, l'icône et l'étiquette peuvent suivre un attribut ; l'épaisseur est la même pour tous les objets d'un
  calque, hors style personnalisé.
- **Un calque lié disparaît de la carte pendant une actualisation.** Et après un échec, alors que
  la fiche annonce que l'ancienne version reste affichée. Il revient quand la conversion réussit.
- **Une conversion longue bloque les autres imports.** Le serveur traite une lecture ou une
  conversion à la fois. Une conversion dure au plus 10 minutes. Un redémarrage du serveur la
  marque en échec : relancez-la avec **Actualiser**.
- **La couverture mobile annonce du réseau là où il n'y en a pas.** Les opérateurs calculent ces
  cartes : au fond d'un vallon, le téléphone peut rester sans réseau. 4G et métropole seulement.
- **Une source est trop grosse.** Au-delà de 200 Mo ou de 300 000 objets, la source est refusée.
- **Essai limité à 50 Mo.** Une Organisation à l'essai a 50 Mo pour les calques liés, les images
  calées, les objets de calque et les fichiers des Messages de ses Opérations.

  Au-delà, un import ou une image est refusé, avec la taille du calque et la place restante ; un
  calque lié qui dépasse une fois converti passe en échec.

  **Actualiser** compte la nouvelle version moins l'ancienne, qui reste affichée en cas de refus.
  Retirer un fichier ou supprimer un calque libère la place aussitôt.

  Le dessin sur la carte, les imports en POI et Zones, les messages texte, les positions et les
  SOS ne sont jamais bloqués.

- **Un tracé est refusé.** 5 000 sommets au plus par ligne ou par polygone, 100 attributs au plus
  par objet.
- **Un calque de référence ajouté à l'Organisation n'arrive pas dans les Opérations déjà
  créées.** Un Admin de l'Opération ajoute la même source depuis le catalogue, ou avec **Adresse
  de tuiles personnalisée**.
