# Vidéos de l'App Terrain, scène APMD

Prérequis : worktree `navis-captures`, API sur 3012, `ors-ign.mjs`, Metro sur 8097, semis `massif`, `animate.mjs` avec `SKIP=valcroissant`, simulateur démarré, connecté à `nina`.

Variables : `REPO`, `API_URL`, `PG_CONTAINER`, `PG_DB=navis_captures`, `UDID`, `PILOTE_DIR` (dossier d'échange), `RAW_DIR` (vidéos brutes).

1. `./construire-pilote.sh <build>`, puis `./lancer-pilote.sh <build>` dans un autre terminal. Arrêt : créer `$PILOTE_DIR/stop`.
2. `node prep-carte.mjs` : relance l'app avec la marque des touches, prépare le fond Plan IGN.
3. `node prises.mjs 01 04` : une prise par numéro.
4. `./finir.sh <sortie>` : 30 images par seconde. `./planche.sh <vidéo> <image>` : contrôle.

- `pilote/` : test XCUITest qui joue les gestes. `touches/` : marque des touches, chargée au lancement, sans changer l'app.
- Ordre utile : 03, 02, 04, 01, 05, 06, 08, 09, 07, 10. 03 et 02 partent d'une Sortie en solo en cours ; 01 la termine puis en relance une.
- 07 coupe `sosEnabled` puis le rétablit.

## Une image par fonction

`LANGUE=fr node details.mjs relancer langue theme diagnostic …` : une prise par nom, dans `sortie-captures/doc-details/<langue>`. Les noms sont les clés de `P` dans `details-terrain.mjs` et `details-terrain-scene.mjs`.
La demande de position d'Android se prend avec `../android/details-position.mjs`, qui efface les données de l'app dans l'émulateur.
Le simulateur n'a pas de caméra : la vidéo du QR code part du lien qu'il contient.
