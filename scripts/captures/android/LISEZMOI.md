# Captures de l'App Terrain, scène « massif »

Prérequis : API sur 3012 et base `navis_captures`, `node cale-ign.mjs` (itinéraires et adresses, ports 8092 et 2322), Metro sur 8097, semis `massif`, `animate.mjs` avec `SKIP=valcroissant`.

Variables : `REPO`, `API_URL`, `PG_CONTAINER`, `PG_DB`, `SCENE=massif`, `ADB`, `SERIE=emulator-5580`, `GPS_FILE`, `PHOTO`. Au choix : `SORTIE` (dossier), `LANGUE=en`, `FUSEAU` (Asia/Bangkok par défaut).

## Android

AVD `Faufil_captures` : 1440 x 2560, densité 560. Les scripts refusent tout appareil qui n'est pas un émulateur.

1. `node paysage.mjs` fabrique la photo du message ; `node gps.mjs` tourne en fond et donne la position.
2. `node connexion.mjs`, puis `node fond.mjs ign-plan`.
3. `node prises.mjs 01 02 … 14`. `06-fin`, `11-fin` et `14-fin` remettent la scène en état.
4. `node opaque.mjs <images>` retire la transparence, refusée par les stores. `planche.mjs` et `galerie.mjs` servent au contrôle.

Vue 13 : installer l'APK de release sans jamais l'ouvrir (il vise la production), masquer l'app de développement, poser l'icône à la main.
Anglais : `persistLanguage('en')` dans l'app et système en `en-US` pour le clavier.

## iPhone

`node prises-iphone.mjs connexion fond 01 02 …`, avec `UDID` et `PILOTE_DIR`. Le pilote est celui de `../iphone` : `construire-pilote.sh`, puis `lancer-pilote.sh`.

Avant le semis, lancer un courtier MQTT sur le port 1893 et démarrer l'API avec `MQTT_URL=mqtt://localhost:1893`.

`photo` envoie la photo du message (`PHOTO`) et la réponse : à lancer après chaque nouveau semis, avant `02`. `07-fin` relance l'app pour ramener la position à l'abri après `07`. `11-fin` retire la destination après `11`.

### iPad

Mêmes commandes avec `APPAREIL=ipad` et l'`UDID` du simulateur : un iPad Pro 13 pouces nommé « Faufil captures iPad 13 » (2064 x 2752). Les scripts cherchent « captures iPad » dans ce nom. Les images vont dans `sortie-captures/ipad/fr`.
