# Captures : deux opérations fictives

| `SCENE` | Opération | Ce qu'elle montre |
|---|---|---|
| `trail` (par défaut) | « Trail des Deux Rives », Secours du Val et Brigade des Cimes | Un événement suivi par deux organisations : 12 Moyens, 21 personnes, un parcours de 26 km, un SOS. |
| `massif` | « Veille du massif, Glandasse », Association de Prévention des Massifs du Diois (APMD) | Une veille en forêt : 10 Moyens, 15 personnes dont 5 en Sortie en solo, une fumée à vérifier, un Check-in manqué. |

Organisations et personnes sont inventées. Les fonds de carte et les lieux-dits sont réels.
Tout se rejoue après un changement de nom ou d'écran.

| Fichier | Rôle |
|---|---|
| `scenes/*.mjs` | Les scènes : noms, points, équipes, messages, trajets. Ce sont les fichiers à modifier. |
| `scene.mjs` | Charge la scène choisie par `SCENE`. |
| `ors-ign.mjs` | Itinéraires et recherche de lieu, par les services publics de l'IGN (réponses gardées dans `cache/`, hors du dépôt). |
| `seed.mjs` | Sème la scène dans une instance locale. Efface la précédente. |
| `animate.mjs` | Garde les positions fraîches pendant les prises de vue. |
| `capture-coordination.mjs` | Refait toutes les vues de l'App Coordination en 2880 x 1800. |
| `planche.py` | Planche d'aperçu d'un dossier de captures. |
| `preparer-details.mjs`, `capture-details.mjs` | Une image par fonction, cadrée sur la fenêtre ou le panneau dont parle la doc. |
| `non-regression.mjs` | Compare tous les écrans de l'App Coordination avant et après une modification. |
| `livrer.py` | Recadre et compresse les prises pour le site et la doc, sous leurs noms de fichiers. |

## Refaire les captures

1. `pnpm run setup`. Dans `apps/api/.env` : `ORS_BASE_URL=http://localhost:8082/ors`, `GEOCODER_KIND=photon`, `GEOCODER_BASE_URL=http://localhost:2322`.
2. `node ors-ign.mjs`, puis `pnpm dev:web`, chacun dans son terminal.
3. `REPO=<dépôt> node seed.mjs`, puis `node animate.mjs` dans un autre terminal.
4. `node capture-coordination.mjs <dossier> [filtre]`, dans l'heure qui suit le semis. `LANGUE=en` met l'interface en anglais ; les textes de la scène restent en français.

Variables : `SCENE` (la même pour les trois commandes), `API_URL`, `WEB_URL`, `REPO`, `PG_CONTAINER`, `PG_DB`, `PLAYWRIGHT`, `SKIP` (Moyens tenus par un vrai téléphone).
Comptes : `<prénom>@example.org`, mot de passe `PASSWORD` de la scène. Trail : `nadia` (coordination), `lea` (terrain). Massif : `claire` (coordination), `nina` (terrain, en solo).

## Une image par fonction

```bash
SCENE=massif node preparer-details.mjs                       # une fois après le semis
SCENE=massif LANGUE=fr node capture-details.mjs sortie/fr '^qr'   # une prise, sans filtre : toutes
python3 livrer.py details sortie/fr sortie fr
```

Les invitations partent par e-mail : garder un serveur SMTP d'essai sur le port 1025.
Les prises de priorité 2 sont dans `details-rares.mjs`, celles d'administration dans `details-admin.mjs`.
Les vidéos 18 à 21 montrent un seul geste (`livrer.py gestes`) ; la 20 demande GDAL (`ogr2ogr`) sur la machine de l'API.
Une prise ratée laisse `<nom>-rate.png`, l'écran entier au moment de l'échec.

## Non-régression

Compare deux versions de l'App Coordination, sur tous les écrans et les principales fenêtres, en tablette (768 x 1024), LG (1024 x 768) et XXL (1536 x 960). `TELEPHONE=1` ajoute le téléphone (390 x 844 et 360 x 640), pour les captures d’une PR, et `SOMBRE=1` les prend en thème sombre.

```bash
pnpm --filter @faufil/command exec vite build --outDir /tmp/avant   # avant de modifier
pnpm --filter @faufil/command exec vite build --outDir /tmp/apres   # après
cd scripts/captures
SCENE=massif node seed.mjs && SCENE=massif node preparer-details.mjs
SCENE=massif node non-regression.mjs /tmp/avant /tmp/apres sortie/non-regression
SCENE=massif node non-regression.mjs /tmp/avant /tmp/apres sortie/non-regression '^pilotage.*--lg'   # une partie
```

- Il faut l'API et `ors-ign.mjs`, pas le serveur web. Arrêter `animate.mjs`, qui déplace les Moyens.
- `avant/` et `apres/` reçoivent les captures, `ecarts/` les écrans qui changent, avec les pixels différents en rouge. Le script finit en erreur s'il reste un écart ou une prise ratée.
- Les deux versions reçoivent les mêmes données à la même heure. Un écart est repris trois fois avant d'être annoncé (`ESSAIS`).
- Compter une dizaine de minutes pour tout. `FILES` règle le nombre de prises en parallèle (4).
- Un nouvel écran s'ajoute dans `ECRANS`.

## À savoir

- La Remontée dans le temps est réservée aux comptes « expérimental » ; le semis l'active pour la première personne du bureau.
- L'attribution d'OpenFreeMap s'affiche en balises brutes dans l'app ; la capture montre le même texte sans les balises.

## Vidéos de l'App Coordination

```bash
SCENE=massif node seed.mjs
SCENE=massif node animate.mjs &                 # positions fraîches pendant tout le tournage
SCENE=massif node film-coordination.mjs sortie/video '^01'   # une vidéo, sans filtre : les 17
./planche-video.sh sortie/video                 # une planche d'images par vidéo, pour relire
```

- `film.mjs` fait avancer l'horloge de la page d'une image à la fois : la vidéo est fluide même sur une machine lente. Compter environ dix minutes de calcul par vidéo sur un serveur sans carte graphique, à cause du Plan IGN vectoriel. `FPS=6` essaie les gestes plus vite.
- Les prises 05 (SOS) et 06 (Check-in manqué) affichent un bandeau d'Alerte partout : ne rien filmer d'autre en même temps. La 01 déplace des Moyens : la filmer seule aussi.
- Les prises changent la scène (Dépêches, Tournées, points). Refaire un semis avant une série complète.
- Une liste déroulante du système ne s'affiche pas à l'image : on voit seulement le choix fait.
- Les boutons sont cherchés par leur clé de traduction (`t()` dans `pw.mjs`).

## Captures de l'App Terrain (Android et iPhone, sur un Mac)

Dossier `android/`, mode d'emploi dans `android/LISEZMOI.md`. Émulateur ou simulateur seulement, jamais un vrai téléphone.

## Vidéos de l'App Terrain (iPhone, sur un Mac)

Dossier `iphone/`, mode d'emploi dans `iphone/LISEZMOI.md`. Un petit test XCUITest (`pilote/`) joue les gestes, `simctl` enregistre. Rien n'est changé dans l'app : la marque des touches est chargée au lancement du simulateur.
