---
sidebar_position: 10
title: Options
icon: layers
description: "Ajouter les itinéraires, la recherche d'adresse et vos tuiles."
pastilles: [Auto-hébergement]
---

# Options

Ces services ne sont pas lancés par défaut.

## Préparer la zone

Les itinéraires et le fond de carte « Rues » servi par l'instance partent d'un même
extrait OpenStreetMap, découpé sur la zone de vos Opérations. Les commandes se lancent
sur le serveur, depuis le dossier du dépôt.

1. Installez les deux outils de découpe (Debian 12 ou Ubuntu 24.04) :

   ```bash
   sudo apt install osmium-tool tilemaker
   ```

   Le découpage demande environ 2 Go de mémoire libre, quelle que soit la taille de
   l'extrait.

2. Téléchargez un extrait qui couvre la zone, une région ou un pays sur
   [download.geofabrik.de](https://download.geofabrik.de/). Pour Monaco :

   ```bash
   curl -LO https://download.geofabrik.de/europe/monaco-latest.osm.pbf
   ```

3. Découpez la zone. Les quatre bornes sont en degrés décimaux, ouest, sud, est, nord :

   ```bash
   bash scripts/prepare-offgrid-box.sh \
     --source monaco-latest.osm.pbf \
     --west 7.40 --south 43.72 --east 7.44 --north 43.76
   ```

   Le script écrit dans `offgrid-box-data/` l'extrait découpé
   (`operation-area.osm.pbf`) et les tuiles (`tiles.mbtiles`). Relancé avec les mêmes
   arguments, il ne refait rien.

4. Ajoutez à `deploy/.env` (remplacez `app.exemple.org` par l'adresse de Faufil
   Coordination, et les bornes par celles de l'étape 3) :

   ```bash
   COMPOSE_PROFILES=ors,tileserver
   ORS_BASE_URL=http://ors:8082/ors
   ORS_COVERAGE_EXTENT=7.40,43.72,7.44,43.76
   FAUFIL_MAP_STYLE_URL=https://app.exemple.org/tiles/styles/basic-preview/style.json
   ```

   Gardez seulement `ors` ou seulement `tileserver` dans `COMPOSE_PROFILES` si vous ne
   voulez qu'un des deux services, avec les variables qui vont avec.

5. Lancez les services :

   ```bash
   ./deploy/faufil start
   ```

## Calcul d'itinéraire (openrouteservice)

Calcule les trajets voiture, poids lourd et à pied dans la zone préparée. Après
`./deploy/faufil start`, copiez l'extrait dans le service puis redémarrez-le :

```bash
docker cp offgrid-box-data/operation-area.osm.pbf faufil-ors-1:/home/ors/files/operation-area.osm.pbf
docker restart faufil-ors-1
```

Au premier démarrage, le service construit son graphe, plus longtemps pour une grande
zone. Vérifiez qu'il est prêt, puis qu'il calcule un trajet (deux points dans la zone,
longitude puis latitude) :

```bash
docker exec faufil-api-1 node -e "fetch('http://ors:8082/ors/v2/health').then(r => r.text()).then(console.log)"
docker exec faufil-api-1 node -e "fetch('http://ors:8082/ors/v2/directions/driving-car?start=7.4197,43.7311&end=7.4280,43.7396').then(r => r.json()).then(j => console.log(j.features[0].properties.summary))"
```

La première commande répond `{"status":"ready"}`, la seconde la distance en mètres et
la durée en secondes. Le graphe reste dans le volume `faufil_ors_data`. Pour une
nouvelle zone, refaites les étapes 3 et 4 de « Préparer la zone », recopiez l'extrait,
puis effacez l'ancien graphe et relancez :

```bash
docker exec faufil-ors-1 sh -c 'rm -rf /home/ors/graphs/*'
./deploy/faufil start
docker restart faufil-ors-1
```

Prévoyez de la mémoire : 6 Go pour un extrait de la taille d'une région, plus pour un
pays. Hors de la zone, Faufil répond « itinéraire indisponible » sans rien casser.

## Recherche d'adresse (Photon)

Pas encore packagée pour l'auto-hébergement. Photon demande un index préconstruit
(environ 180 Go pour la planète, beaucoup moins pour un pays). Tant que
`GEOCODER_BASE_URL` est vide, la recherche de lieux répond simplement « aucun
résultat ».

## Fond de carte servi par l'instance

Par défaut, les cartes viennent de fournisseurs publics. Avec le profil `tileserver`,
Caddy sert les tuiles de la zone préparée sous `https://<adresse de Faufil
Coordination>/tiles/`, en HTTPS, sans autre nom de domaine. Le style à mettre dans
`FAUFIL_MAP_STYLE_URL` est `/tiles/styles/basic-preview/style.json` à cette adresse.
Vérifiez qu'il répond :

```bash
curl -s https://app.exemple.org/tiles/styles.json
```

Seul le fond « Rues » vient de votre serveur, et seulement dans la zone préparée. Les
autres fonds restent tiers. Sur une côte, la mer s'affiche comme la terre.

Quand `FAUFIL_MAP_STYLE_URL` est rempli, « Rues » devient le fond par défaut des deux
apps. Un fond choisi à la main reste choisi. Les autres fonds portent la mention
« En ligne » dans le sélecteur. Si l'un d'eux ne se charge pas, la carte affiche « Rues »
avec le message « Fond indisponible, Rues affiché ».

## Relief de la carte 3D servi par l'instance

Par défaut, le relief de la carte 3D de Faufil Coordination vient de Mapterhorn, un
service en ligne. Le profil `tileserver` peut le servir lui-même, y compris sur une box
sans Internet.

1. Installez `pmtiles` : téléchargez l'archive de votre système sur
   [github.com/protomaps/go-pmtiles/releases](https://github.com/protomaps/go-pmtiles/releases),
   décompressez-la et placez le fichier `pmtiles` dans `/usr/local/bin`.

2. Ajoutez `--relief` à la commande de l'étape 3 de « Préparer la zone » :

   ```bash
   bash scripts/prepare-offgrid-box.sh \
     --source monaco-latest.osm.pbf \
     --west 7.40 --south 43.72 --east 7.44 --north 43.76 \
     --relief
   ```

   Le script télécharge depuis Mapterhorn le relief de la zone, jusqu'au zoom 15, et
   l'écrit dans `offgrid-box-data/relief.pmtiles`. Comptez 3,6 Go pour un département de
   montagne comme les Hautes-Alpes, 70 Mo pour un carré de 16 km de côté. Relancé avec
   les mêmes arguments, il ne refait rien. Les tuiles du fond de carte déjà préparées ne
   sont pas refaites.

3. Ajoutez à `deploy/.env` :

   ```bash
   FAUFIL_TERRAIN_URL=https://app.exemple.org/tiles/data/relief/{z}/{x}/{y}.webp
   ```

4. Relancez Faufil, puis le service de tuiles, qui lit sa nouvelle configuration au
   démarrage :

   ```bash
   ./deploy/faufil start
   docker restart faufil-tileserver-1
   ```

Hors de la zone préparée, la carte 3D reste plate. La mention « © Mapterhorn » reste
affichée : les données sont les mêmes.

Pour retirer la 3D, mettez `FAUFIL_TERRAIN_URL=off`. Le bouton **3D** disparaît de la
carte, et la case **3D** des réglages de carte sur téléphone, même sur un poste qui
l'avait choisie.

## Balises Meshtastic

Le mode **privé** ne demande aucun service : la réception passe par un poste App Coordination
relié en USB à une balise. Le mode **public** (écoute d'un serveur MQTT Meshtastic
public) n'est pas encore branché.
