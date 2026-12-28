# App Terrain (`@faufil/field`)

**React Native bare**, pas Expo : contrôle natif complet jugé nécessaire pour les deux
points techniques durs (foreground service Android persistant, notifications critiques
perçant le verrouillage), plutôt que de dépendre des config plugins Expo pour ces mêmes
besoins. Compromis assumé : maintenance native plus lourde pour une petite équipe.

Scaffoldée via `@react-native-community/cli init` (React Native 0.86).

## Socle technique

- **Auth** : Better Auth, plugin `bearer()` (`packages/db/src/auth.ts`) ; jeton de session
  dans le Keychain/Keystore via `react-native-keychain`, jamais en `AsyncStorage`, pas de
  `@better-auth/expo`.
- **tRPC** : `@trpc/client` + `AppRouter` de `@faufil/shared` ; temps réel par le canal SSE
  unique `realtime.subscribeField`.
- **Navigation** : React Navigation (voir « Navigation par onglets »).
- **Tests** : Jest (pas de runner Vitest/RN maintenu).
- **Localisation** : `src/lib/location/` expose l'interface `LocationProvider` avec une
  seule implémentation, `transistorsoft-provider.ts` (`react-native-background-geolocation`,
  foreground service Android persistant / mode arrière-plan iOS). Le commutateur
  `LOCATION_PROVIDER` et le repli foreground ont été retirés avec le chemin d'envoi JS
  : les positions partent par le service HTTP natif du SDK vers
  `/api/v1/position`. `src/hooks/usePositionTracking.ts` est agnostique du provider.
  Escalade de permission Android « Toujours autoriser » gérée par le SDK
  (`locationAuthorizationRequest: 'Always'`) ; texte de rationale fixé par
  `backgroundPermissionRationale` (sinon placeholder `[CHANGEME]`). En build DEBUG sans clé
  de licence, le bandeau « LICENSE VALIDATION FAILURE » au démarrage est attendu et non
  bloquant.
- **Pièges rencontrés** :
  - Au démarrage, lire `state.enabled` renvoyé par `ready()` avant `start()` : avec
    `stopOnTerminate: false`, le SDK reprend seul et un `start()` naïf lève « Waiting for
    previous start action to complete ».
  - `AuthorizationStatus`/`DesiredAccuracy` ne sont pas des exports nommés au runtime
    malgré le `.d.ts` : utiliser `BackgroundGeolocation.AuthorizationStatus.Always`.
  - pnpm ne lie pas certaines dépendances transitives que Gradle doit résoudre depuis
    `apps/field/node_modules` : `@react-native/gradle-plugin`, `@react-native/codegen` et
    `hermes-compiler` (sans lui, `assembleRelease` échoue sur « Couldn't determine Hermesc
    location ») sont en devDependencies explicites, épinglées sur la version résolue par
    `react-native`.

### Recette émulateur / simulateur

La détection de mouvement de transistorsoft repose sur l'accéléromètre physique : un
émulateur Android ou un simulateur iOS n'en simule pas, donc le SDK y reste
*stationary* indéfiniment et `onLocation` ne se déclenche jamais. Ni l'injection de
coordonnées (`adb emu geo fix`) ni l'attente (testé jusqu'à ~4 min) n'y changent quoi que
ce soit. Le SDK expose lui-même l'échappatoire prévue pour ce cas — `changePace()` — et
l'app la met à disposition dans l'onglet **Plus** (voir la recette ci-dessous).

**Recette :**

1. Onglet **Plus** → dérouler la section diagnostics → carte **« Pipeline de
   position »**.
2. Lire l'**état du SDK** affiché en clair. C'est ce qui distingue trois pannes qui,
   sans lui, se ressemblaient toutes (« rien n'arrive ») :
   - *arrêté* → le SDK n'a pas démarré : le problème est en amont (permission, `ready()`,
     `start()`), pas dans l'émission.
   - *immobile* → le SDK tourne mais se croit à l'arrêt. Sur émulateur c'est l'état
     normal et permanent ; passer à l'étape 3.
   - *en mouvement* → le SDK émet. Si rien n'atterrit côté serveur, la panne est dans
     l'envoi (file d'attente, réseau, API) — voir la journalisation détaillée ci-dessous.
3. Activer **« Forcer le mode en mouvement »** : appelle `changePace(true)`. Le SDK sort
   de l'état stationnaire sans accéléromètre et se met à émettre des positions comme sur
   un téléphone en déplacement. L'état affiché se rafraîchit sur la transition
   (`onMotionChange`), sans polling.
4. Injecter des déplacements pour faire varier les coordonnées :
   - Android : `adb emu geo fix <lon> <lat>` (répété avec des valeurs différentes).
   - iOS : Simulator → *Features → Location → Custom Location…*, ou *City Run*.
5. Vérifier que les positions arrivent dans `asset_positions` / `position.listCurrent` —
   la même table et la même query que lit la carte live de l'App PC.
6. Désactiver l'interrupteur en fin de test : `changePace(false)` remet le SDK dans son
   comportement normal.

Rien de tout cela ne tourne sans qu'on y touche : `changePace()` n'est jamais appelé au
démarrage, et l'écran passe par l'interface `LocationProvider` plutôt que par un import
direct de `BackgroundGeolocation` (voir « Localisation » plus haut).

**Ce que la recette ne remplace pas — nécessite un vrai device** : le report périodique
("heartbeat") pendant que l'app est en arrière-plan ET l'appareil réellement immobile.
Forcer le mode en mouvement teste le pipeline d'émission, pas la cadence du heartbeat en
conditions d'usage. Le mécanisme choisi (`heartbeatInterval` + `onHeartbeat`, un callback
natif planifié plutôt qu'un `setInterval` JS — ce dernier confirmé ne PAS se déclencher en
arrière-plan, testé et écarté) est architecturalement le bon choix, mais sa cadence réelle
reste à vérifier sur un téléphone réel avant de considérer comme acquise la remontée de
position toujours active, y compris à l'arrêt.

## Diagnostic terrain

Deux journaux distincts, tous deux dans l'onglet **Plus** → section
**Diagnostic**, pour expliquer après coup un problème constaté sur le terrain (ex. une
position non transmise en arrière-plan) sans rebuild :

- **Journalisation détaillée du pipeline de position** (carte « Diagnostic terrain ») :
  activité native du SDK, y compris sa validation de licence (ligne « LICENSE »), et
  événements JS (`onLocation`/`onHeartbeat`, cycle de vie), dans un seul fichier
  chronologique. **Active par défaut** (`FIELD_DEBUG_LOGGING_DEFAULT = true`,
  `lib/field-debug.ts`), désactivable par appareil ; un changement ne prend effet
  sur les journaux natifs qu'au prochain lancement complet (`ready()` est mémoïsé).
  Remontée automatique au retour au premier plan, au plus une fois par minute, lisible dans
  le drill-down Tracker de Supervision terrain ; export manuel par « Exporter
  les journaux de position » si l'appareil n'a jamais téléversé. Les
  tentatives d'envoi visibles sont celles du service HTTP natif, pas d'un `position.report`.
- **Journal de diagnostic général** : toujours actif, sans réglage ; erreurs JS non
  interceptées, échecs réseau tRPC, événements de cycle de vie notables (permission GPS,
  démarrage/arrêt du tracking). Persisté localement, l'export (« Exporter les logs de
  diagnostic ») couvre les 2 dernières heures, redémarrages compris.

## Navigation par onglets

`@react-navigation/bottom-tabs`, **4 onglets — Carte / Moi / Messages / Plus**
(`screens/MainTabs.tsx`), affichés dès que l'Opération est choisie, sans
attendre l'affectation du Moyen.

- **`usePositionTracking` vit sur le wrapper d'onglets**, pas sur un écran : un onglet qui
  perd le focus n'est pas démonté par React Navigation, mais le remonter d'un cran reste
  ce qui garantit que le tracking survit à la navigation. Il ne démarre qu'une fois le
  Moyen effectivement affecté (`operationId` passé à `null` jusque-là — conforme aux
  règles des hooks tout en ne déclenchant rien avant l'affectation).
- **Le roster passe par `assignment.listMyOrganizationRoster`**, jamais par `listActive` :
  cette dernière ne filtre pas par organisation (elle sert le panneau Équipes de l'App PC,
  qui doit voir toutes les Organisations participantes), donc la réutiliser côté terrain
  ferait fuiter les Moyens d'autres Organisations tant que le vrai réglage de visibilité
  inter-organisation n'existe pas.
- **Pause du tracking** : c'est le statut `unavailable`, indéfini et sans durée, dont la
  garantie de coupure est **serveur**. Le radar inter-organisation reste hors scope.

## Lancer l'app

Depuis la racine du repo :

```bash
pnpm --filter @faufil/field dev      # Metro
pnpm --filter @faufil/field android  # build + lance sur émulateur/device Android
pnpm --filter @faufil/field ios      # nécessite un premier `bundle exec pod install` (voir ci-dessous)
```

L'API (`apps/api`) doit tourner en local (`pnpm --filter @faufil/api dev`, port 3002 par
défaut). `src/lib/server-profile.ts` pointe l'émulateur Android sur `10.0.2.2:3002` (l'alias
documenté de l'émulateur vers le `localhost` de la machine hôte — l'émulateur ne peut pas
résoudre `localhost` lui-même) et le Simulateur iOS sur `localhost:3002` directement
(celui-ci partage la pile réseau de la machine hôte).

### Ajouter une dépendance native Android — piège de l'autolinking

`android/build/generated/autolinking/autolinking.json` (généré par le plugin Gradle React
Native au moment de la configuration, via `autolinkLibrariesFromCommand()` dans
`android/settings.gradle`) **ne se régénère pas automatiquement** quand une nouvelle
dépendance native est ajoutée à `package.json` — ni `./gradlew clean`, ni
`--rerun-tasks` sur `:app:generateAutolinkingNewArchitectureFiles` ne le forcent
(ce n'est pas un output de tâche Gradle classique, `clean` ne le touche pas). Symptôme :
crash immédiat au lancement, `The package '<module>' doesn't seem to be linked`, alors
même que `react-native config` (exécuté depuis `apps/field`) détecte correctement le
module — l'écart n'est visible qu'entre ce fichier généré et la détection live.

Pour forcer la régénération après l'ajout d'un module natif :

```bash
rm -rf android/build/generated/autolinking
cd android && ./gradlew :app:generateAutolinkingNewArchitectureFiles && cd ..
pnpm --filter @faufil/field android
```

Vécu avec `react-native-compass-heading` : un APK reconstruit *après* l'ajout de
la dépendance restait cassé tant que ce dossier n'était pas supprimé à la main.

Piège annexe côté émulateur/device : réinstaller un APK signé par un `debug.keystore`
différent de celui déjà installé échoue silencieusement côté `gradlew` avec
`INSTALL_FAILED_UPDATE_INCOMPATIBLE` : désinstaller l'app (`adb uninstall com.navisfield.debug`
pour un build debug, `com.navisfield` pour un release) avant de relancer le build si ça arrive.

### iOS — premier lancement

```bash
cd ios
bundle install       # une seule fois
bundle exec pod install
cd ..
pnpm --filter @faufil/field ios
```

Après l'ajout ou la mise à jour d'un module natif dans `package.json`, relancer
`bundle exec pod install` dans `ios/` et commiter `Podfile.lock` (et `PrivacyInfo.xcprivacy`
s'il change) dans la même PR. Sinon l'app compile, puis plante au premier appel du module
(« could not be found »).

La somme de contrôle de `hermes-engine` dans `Podfile.lock` contient le chemin du dépôt sur le
disque. Après un `pod install` lancé dans un worktree, ne pas commiter cette ligne.

Build release et distribution iOS : lanes fastlane `ios_device`, `ios_testflight`,
`ios_submit_release`. La clé de licence iOS de `react-native-background-geolocation`
(distincte de la clé Android) va dans `ios/NavisField/License.local.xcconfig`
(`NAVIS_TRANSISTORSOFT_LICENSE = …`, fichier ignoré par git), associé à la configuration
Release dans Xcode. Sans elle, le build marche avec le comportement limité du SDK.

### Build release Android (APK signé, à partager hors émulateur)

Les propriétés se posent dans le `gradle.properties` **global** (`~/.gradle/`, hors du
repo) :

- `NAVIS_TRANSISTORSOFT_LICENSE` : clé de licence Android de
  `react-native-background-geolocation`. Sans elle, le build marche avec le comportement
  limité du SDK (bandeau « LICENSE VALIDATION FAILURE »).
- `NAVIS_RELEASE_STORE_FILE` (relatif à `android/app/`), `NAVIS_RELEASE_KEY_ALIAS`,
  `NAVIS_RELEASE_STORE_PASSWORD`, `NAVIS_RELEASE_KEY_PASSWORD` : la keystore de signature.
  Sans elles, le build est signé avec la clé debug.

Puis `cd apps/field/android && ./gradlew assembleRelease` ; l'APK sort dans
`app/build/outputs/apk/release/app-release.apk`.

### Build release Android pour Google Play (AAB)

Le Play Store exige un **Android App Bundle** (`.aab`), pas un APK. Même config et
même signature que l'APK ci-dessus, seule la tâche Gradle change (`bundleRelease` au
lieu de `assembleRelease`) :

```bash
pnpm --filter @faufil/field bundle:android
# ou directement :
cd apps/field/android && ./gradlew bundleRelease
```

L'AAB sort dans `apps/field/android/app/build/outputs/bundle/release/app-release.aab`.

Trois points importants pour un upload Play :

- **Signature** : sans les propriétés `NAVIS_RELEASE_*` (`gradle.properties`), le build
  retombe sur la **debug keystore** et l'AAB sera **rejeté par Play**. Configure la vraie
  keystore release (propriétés ci-dessus) d'abord.
- **Version** : la source unique est `apps/field/VERSION` ; `versionName`
  en dérive. Un `bundleRelease`/`assembleRelease` **sans** `NAVIS_VERSION_NAME` échoue
  désormais explicitement (il renvoie vers la lane fastlane) au lieu de produire un APK
  à `1.0` — passe la propriété (ou lance `bundle exec fastlane android`).
- **`versionCode` strictement croissant** à chaque upload. Le défaut est `1` —
  pour un vrai build Play, passe `NAVIS_VERSION_NAME`/`_CODE` explicitement :
  ```bash
  cd apps/field/android && ./gradlew bundleRelease \
    -PNAVIS_VERSION_NAME=1.11.0 -PNAVIS_VERSION_CODE=2
  ```

**Publication** : l'upload vers les stores passe par les lanes fastlane `release_stores`
et `android_play`, lancées depuis le poste du mainteneur.
