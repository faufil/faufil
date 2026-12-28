# App PC (`@faufil/command`)

Scaffoldée : Vite + React + TypeScript, TanStack Router, Tailwind v4, pattern
shadcn/ui sur Radix, react-i18next câblé sur `@faufil/i18n`. Une SPA, pas de Next.js :
aucun besoin SSR/SEO pour un outil interne derrière authentification.

```bash
pnpm --filter @faufil/command dev       # serveur de dev
pnpm --filter @faufil/command build     # build de prod
pnpm --filter @faufil/command test      # vitest --passWithNoTests (suites unitaires ciblées, cf. "Tests")
pnpm --filter @faufil/command test:e2e  # suite Playwright (e2e/) — démarre l'API + vite toute seule
```

### Prérequis e2e

`test:e2e` démarre lui-même l'API (`apps/api`, port 3002) et vite — plus rien à lancer à la
main. Le seul prérequis est **Postgres, via Docker, migré** :

```bash
docker compose up -d postgres                       # service `postgres` (timescaledb-ha:pg16)
pnpm --filter @faufil/db db:migrate                  # applique les migrations Drizzle
pnpm --filter @faufil/command test:e2e               # API + vite démarrés automatiquement
```

Chaque spec provisionne son propre utilisateur neuf côté serveur (la route de sign-up
publique est fermée) via le CLI dev `provision:e2e-user` — aucune nouvelle
surface HTTP, rien qui puisse fuiter en production.

Certaines specs écrivent directement en base (`e2e/psql.ts`) avec `docker compose exec`
lancé depuis la racine du dépôt : le nom du dossier du clone n'a pas d'importance. Dans
un worktree, `docker compose` déduit un autre nom de projet et ne trouve pas le
conteneur. Donner alors son nom avec `PG_CONTAINER` (voir `docker ps`) :

```bash
PG_CONTAINER=navis-postgres-1 pnpm --filter @faufil/command test:e2e
```

## Ce qui est câblé

- **Routing** : `src/router.tsx` — arbre en code (pas de génération file-based).
  `/login` public ; tout le reste passe par une route de layout protégée
  (`beforeLoad` vérifie la session via `authClient.getSession()`, redirige vers `/login`
  sinon) qui rend `AppShell` (header : email, sélecteur de langue, thème, déconnexion ;
  lien "aller au contenu" pour le clavier ; `<main>` centré `max-w-6xl`).
  Navigation emboîtée suivant le modèle de domaine : `/` (liste des
  Organisations, carte cliquable) → `/organizations/$organizationId` (onglets en
  sous-routes : `operations`, `templates`, `layers`, `trackers`, `members`, `settings`,
  navigation `components/org-sidebar-nav.tsx`) → `/operations/$operationId` (onglets en
  sous-routes : `equipes`, `poi`, `messages`, `journal`, `timeTravel`
  partageant une carte montée, et `parametres`, menu `pages/operation-workspace/icon-rail.tsx`).
  Chaque onglet est un segment d'URL. Routes hors layout protégé :
  `/login`, `/reset-password`, `/invitations/$invitationId` et
  `/organization-invitations/$invitationId`, `/org-invite/$inviteId`,
  `/p/$operationId` (lien public en lecture seule) et `/no-command-access`.
  `/my-operations` (Opérations actives de l'utilisateur courant tous rôles/Organisations
  confondus, plus ses invitations en attente) et `/profile` sont sous le layout protégé.
  Fil d'Ariane (`ui/breadcrumb.tsx`, `Link` enveloppé via `createLink` de
  TanStack Router pour garder le typage `to`/`params`) sur les pages imbriquées.
- **Auth** : `src/lib/auth-client.ts` — client React Better Auth (`better-auth/react`),
  cookie de session httpOnly, `credentials: 'include'` (cross-origin en dev).
  `src/pages/login-page.tsx` couvre email/mot de passe, le lien magique
  (`signIn.magicLink`) et le challenge 2FA (TOTP + codes de secours) ;
  l'inscription de ce compte 2FA se fait depuis la page Profil.
- **tRPC** : `src/lib/trpc.ts` — `@trpc/tanstack-react-query`, `AppRouter` importé
  depuis `@faufil/shared` en type-only. `httpBatchStreamLink` pour les queries/mutations, plus
  `httpSubscriptionLink` (SSE) pour `realtime.subscribe` (canal générique
  unique ; premier domaine migré : Position) — le flux temps réel
  affiché sur la carte de l'Opération. Consommé par les pages
  d'Organisation/Opération (liste + CRUD Organisation/Opération/Équipe/Moyen/Point
  d'intérêt/Types de Moyen et de POI/Membres, schémas Zod partagés avec le serveur via
  `@faufil/domain`) — `assetStatus.list`/`assetType.list`/`poiType.list` alimentent
  respectivement les sélecteurs de statut, de Type de Moyen et de Type de POI à la
  création d'un Moyen/Point d'intérêt.
- **Style** : Tailwind v4 via `@tailwindcss/vite` (config CSS-first dans `src/index.css`,
  pas de `tailwind.config.js`). Tokens light/dark synchronisés depuis le projet Claude
  Design "App PC" : identité verte sur `--primary`/`--ring`, une échelle `--secondary`
  (doré/olive) pilotant le variant "secondary" des boutons/badges, une échelle de gris
  chauds `--warm-*`, et un token sémantique `--warning` (ambre) pour distinguer les
  Opérations d'entraînement. Police Outfit (package local
  `@fontsource/outfit`, `--font-sans`/`--font-heading`) — `src/lib/use-theme.ts` bascule la classe `.dark`,
  persisté en `localStorage`, pas de détection de préférence système. Les couleurs sont
  la source unique partagée avec App Terrain via `@faufil/design-tokens`
  (`packages/design-tokens`), dont `sync.test.ts` fait échouer la CI si `index.css`
  diverge des valeurs `oklch()` du package. Tout futur travail UI réutilise en priorité
  les composants existants (`ui/`, composants Faufil partagés),
  passe par ces tokens plutôt que des valeurs en dur, et que les nouveaux composants
  sont génériques, réutilisables et accessibles.
- **i18n** : `createI18nInstance()` de `@faufil/i18n`, monté via `I18nextProvider` dans
  `src/main.tsx`, langue initiale lue du `localStorage` (`src/lib/language-storage.ts`).
  Les clés vivent dans `packages/i18n/src/locales/{fr,en}.json` — jamais de texte en dur
  dans le JSX. Sélecteur dans le header (`src/components/language-switcher.tsx`).
- **Composants** : shadcn/ui CLI initialisé avec `-b radix` (`components.json`,
  `src/components/ui/`) — pas la base `base-ui` par défaut de la CLI actuelle, Radix reste
  le choix retenu pour sa maturité. `ui/select.tsx` est un `<select>` natif
  stylé comme `Input` plutôt qu'un `Select` Radix — garde `register()` de React Hook Form
  trivial, même logique pragmatique que la déviation `<Form>` ci-dessous.
  Formulaires en React Hook Form + Zod directement sur `Input`/`Select` (pas le wrapper
  `<Form>` du CLI shadcn — son comportement sur cette version/style `radix-nova` n'a pas
  généré de fichier exploitable), avec un petit set de composants partagés dans
  `src/components/` pour éviter de recopier le pattern liste+dialog à chaque entité :
  `form-field.tsx` (label + contrôle + erreur), `create-entity-dialog.tsx` +
  `hooks/use-create-entity-dialog.ts` (dialog + React Hook Form + le enchaînement
  mutation→reset→fermeture), `entity-grid.tsx` (chargement/vide/grille), `section-header.tsx`
  (titre de page/section), `operation-meta.tsx` (badges statut/type d'une Opération).
  Édition/suppression d'Opération/Équipe/Moyen (le CRUD serveur existait déjà, seule
  l'UI manquait) : `entity-form-dialog.tsx` + `hooks/use-edit-entity-dialog.ts`
  — même forme que le duo create, mais sans trigger intégré (une seule instance de dialog
  par section, pilotée par "quelle ligne est sélectionnée", ré-`reset()` le formulaire à
  chaque ouverture puisque l'instance est réutilisée) — délibérément pas fusionné avec
  `create-entity-dialog.tsx`/`use-create-entity-dialog.ts` malgré la ressemblance, pour ne
  pas retoucher du code déjà testé e2e pour un gain marginal. `confirm-delete-dialog.tsx`
  sur `ui/alert-dialog.tsx` (primitive `AlertDialog` Radix, sémantique dédiée à la
  confirmation destructive : suppression définitive, pas de corbeille).
  Organization a aussi maintenant édition/suppression (même pattern que Opération, y
  compris `organization.list`/`.get` désormais scopés au membership de l'appelant côté
  serveur — voir plus bas). Rôle affiché (`role-badge.tsx`) et actions désactivées/grisées
  quand le Rôle d'Organisation de l'utilisateur ne permet pas l'action
  (`lib/authorization.ts`'s `canManageOrg`, miroir client de la liste `['EDITOR','ADMIN']`
  déjà appliquée côté serveur) — pas juste laissé échouer côté serveur, ni masqué : le
  bouton reste visible mais `disabled`, avec un `title` expliquant pourquoi.
  Deux nouveaux composants partagés depuis les Types de Moyen/POI et la page Organisation :
  `icon-picker.tsx` (grille d'icônes lucide-react curées, `@faufil/domain`'s `ICON_NAMES`)
  et `entity-list.tsx` (sibling en lignes compactes d'`entity-grid.tsx`, pour les sections
  où une grille de Cards est trop lourde — Équipes/Moyens/Membres des Paramètres
  d'Opération).
- **Tests** : deux niveaux. Vitest + jsdom + React Testing Library pour les suites
  unitaires (`vitest.config.mts`, séparé de `vite.config.ts` parce que ses plugins
  ESM-only cassent le chargeur de config de vitest 2.x). Playwright (`playwright.config.ts`,
  `e2e/`, `test:e2e`) pour le vrai serveur de dev, chaque spec provisionnant son
  utilisateur via `provision:e2e-user`. `pnpm test` à la racine ne lance que Vitest. La
  suite Playwright tourne chaque nuit sur `main`, sur une base neuve. Les PR ne la lancent pas.
- **Messages** : onglet `messages` d'une Opération
  (`pages/operation-workspace/messages-panel.tsx` et voisins), un seul concept Message à
  cible `operation`/`organization`/`team`/`asset`, qui remplace les anciennes Diffusions.
- **Remontée dans le temps** — vue de rejeu par curseur temporel sur la carte
  d'Opération : `time-travel-scrubber.tsx` + `lib/time-travel-playback.ts`, alimentés par
  le sous-routeur `replay`.
- **Trackers d'organisation / Meshtastic** — registre "Mes balises"
  (`organization-workspace/trackers-panel.tsx`) et assistant de provisionnement Web-Serial
  (`lib/meshtastic-provisioning.ts`) ; la réception canal public passe par un daemon MQTT
  autonome côté serveur.
- **Administration d'instance**, dans `pages/instance-admin/` :
  lecture seule sur les données des Organisations (seules les invitations d'Organisation, la
  purge et la gestion des Instance Managers écrivent). `/instance-admin` est la Vue d'ensemble (tuiles et courbes, « À
  traiter », Adoption par Organisation, derniers comptes, activité récente), puis
  annuaires des Organisations, utilisateurs et Opérations de toute l'instance (Journal
  d'une Opération compris), supervision terrain et drill-down des trames d'un Tracker,
  journal d'audit, boîte de réception Feedback, invitations d'Organisation, purge,
  gestion des Instance Managers.
- **Versioning** — le `"version"` de `package.json` reste volontairement `"0.0.0"` ;
  la source de vérité, c'est `VITE_BUILD_SHA`/`VITE_BUILT_AT`, un build-arg Docker
  (`Dockerfile`, injecté par la chaîne de déploiement, même build que l'image `api` :
  voir `apps/api/README.md`), inlinés par Vite (`import.meta.env.VITE_*`) et affichés sur
  la page Profil à côté de la version d'API (`fetch('/health')` en direct). Absents en dev
  local (`undefined`), affichés comme "inconnu".

## Ce qui n'est volontairement pas câblé

- **Géométrie des Points d'intérêt** — `point` uniquement par design (les anciens
  genres `ligne`/`zone` de POI ont disparu ; un polygone sur la carte est désormais une
  Zone, entité distincte). Les Zones elles-mêmes (dessin,
  édition des sommets, Types de Zone, `interdite`/`information`, avoidance ORS) sont
  construites — voir `zone-dialogs.tsx`/`operation-map.tsx` et le bullet suivant.
- **Itinéraire ORS** — `RoutingProvider`/`OrsRoutingProvider` (backend) et le tracé
  sur la carte App PC sont construits (openrouteservice auto-hébergé, optionnel via
  `docker-compose.yml`'s `ors` service, `avoid_polygons` alimenté par les Zones `interdite`
  actives). Restent hors périmètre (suivis explicites, pas des lacunes de ce jalon) : filtrage
  géographique des Zones envoyées à ORS et itinéraire ligne droite pour les profils
  `nautical`/`aerial` (sans équivalent ORS). Le recalcul automatique lors d'un changement
  de Zone, lui, est construit (`recomputeAssignmentsCrossingZone`).
- **Anonymisation RGPD programmée** : construite côté serveur
  (`retentionWindowDays` par Organisation, tâche quotidienne
  `sweep-operation-history-retention`), en plus de
  l'anonymisation immédiate à la suppression de compte
  (`packages/db/src/account-deletion.ts`).
- **Pont TAK/CoT** : non câblé.
