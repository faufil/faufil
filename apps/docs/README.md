# apps/docs

**Public** documentation for Faufil (the user-facing site), built with
[Docusaurus](https://docusaurus.io). Bilingual **FR/EN**, **fully offline** search, **static**
output, deployed at `docs.faufil.org` (`docs.navis.earth` redirects there). The pages
say Faufil; technical names stay as the code spells them
(`@faufil/*`, `FAUFIL_*`, `deploy/faufil`).

This site has its own `docs/` subfolder for its Docusaurus content (see Structure below),
hence `apps/docs/docs/`. The pages live next to the code so that a change and the text that
describes it ship in the same commit.

## Developing locally

From the monorepo root:

```bash
pnpm install
pnpm --filter @faufil/docs start     # http://localhost:3000  (default locale: fr)
pnpm --filter @faufil/docs start:en  # preview the English locale
```

## Building

```bash
pnpm --filter @faufil/docs build   # generates ./build (static, FR + EN)
pnpm --filter @faufil/docs serve   # serve the build locally
```

## Structure

- `docs/` — the content (Markdown), organized into 4 pillars:
  - `concepts/` — vocabulary, roles and visibility (cross-cutting foundation)
  - `app-terrain/` — mobile app guide
  - `app-coordination/` — command app guide
  - `ressources/` — FAQ, glossary, security, release notes
  - five feature sections, one page per feature: `securite/`, `equipe/`,
    `carte/`, `pilotage/`, `apres/`. A section with no page yet stays out of the menu.
  - **Page plan** (feature sections only): level-2 headings in this order, a heading with
    nothing to say is left out: « À quoi ça sert », « Activer », « Côté coordination », « Côté terrain »,
    « Sans réseau », « Limites et problèmes fréquents ». `tests/page-plan.test.ts` enforces it.
    A page useful in the field starts with `app: true` in its front matter: it will ship inside
    the field app, so plain Markdown only (no JSX, no import, no table under « Côté terrain »).
    Model page: `docs/securite/sos.md`. A moved page keeps its public URL through `slug`.
- `docs/videos/index.mdx` — the `/videos` page, with every video of `static/videos/app-coordination/`
  and `static/videos/app-terrain/` (H.264, field app 720 px wide, under 2 MB, plus a `.jpg` poster of
  the same name). Title, description, duration and feature page of each video are in
  `src/videos.ts`, which the home page also reads; `tests/videos.test.ts` fails when a file and that
  list differ. `navis-website` serves its own copy under the same names. To film them again, see
  `scripts/captures/README.md`.
- `static/img/captures/<lang>/{coordination,terrain}/` — screenshots (WebP, under 200 KB: 1600 px wide
  for Coordination, 720 px for the field app). Every screen exists in both languages, and an
  English page links the `en/` copy (`tests/english-captures.test.ts` checks it).
  `static/videos/app-coordination/` holds the Coordination videos.
  To shoot them again: seed the fictional operation with `scripts/captures/seed.mjs`, then run
  `capture-coordination.mjs` (Coordination, `LANGUE=en` for English), the scripts of
  `scripts/captures/iphone/` and `android/` (field app), and `livrer.py` to crop and compress
  them under their file names. Every step and variable is in `scripts/captures/README.md`.
  The operation, the association and the people shown are fictional.
- The release notes page (`notes-de-version.md` in `ressources/`) is **generated, not
  committed**: `scripts/generate-release-notes.mjs` writes it from the repo root's
  `docs/changelog/user.md` before every `start`/`build`. Edit that source, never the
  generated page: it's gitignored and gets overwritten. It has no menu entry: « Nouveautés »
  links to it.
- « Nouveautés » (`nouveautes.mdx` in `ressources/`, French and English) is generated the same way
  by `scripts/generate-whats-new.mjs`, from the short release notes in
  `packages/i18n/src/release-notes/`. A missing or invalid file stops the build, and the `next`
  entry is never published.
- `docs/developpeurs/` — the developer section. `reference.md` (French and English) is **generated
  and committed**: `node scripts/api-reference.ts` (from `apps/docs`) writes both pages from
  `apps/api/openapi.json`, and `tests/api-reference.test.ts` fails when they are behind. The French
  summary of a route is kept in that script under its English text: a summary changed in the API
  needs its translation there. The example page shows `examples/api-client/list-operations.mjs`
  itself: an empty code block with `file=<path from the repo root>` in its meta gets the file's
  content at build time (`src/remark/code-files.ts`); a block that already has text is refused.
- `docs/auto-hebergement/` — the self-hosting guide, in the « Votre serveur » section of the menu,
  followed by « Administration d'instance ». Its page order is in `src/self-hosting-guide.ts`.
- A folder whose name starts with `_` is **hidden from the published site** (Docusaurus
  ignores it). To publish it, drop the `_` and add its pages to the menu.
- `docusaurus.config.ts` — site configuration (i18n, theme, search)
- `sidebars.ts` — the menu, written by hand in ten sections (Démarrer, Votre serveur, Sécurité,
  Équipe, Carte, Pilotage, Après l'opération, Administrer, Développeurs, Aide). A new page needs an entry there, or
  `tests/menu.test.ts` fails. The two app overview pages (`/app-terrain`, `/app-coordination`) have no entry
  and keep the menu through `displayed_sidebar: main`.
- **Page header:** every visible page has `icon` (a [Lucide](https://lucide.dev) icon name) and
  `description` (a few words, shown under the title) in its front matter, in French and English.
  The menu shows the icon. The drawings are copied into `src/icons/lucide.ts`, with no package to
  install: to use a new icon, copy its `node` array from Lucide there.
  `share_title` and `share_description` set what a shared link shows (`<title>`, `og:title`,
  `og:description`); without them, sharing uses `title` and `description`. The share sentence is
  50 to 160 characters, and two pages of one language never share a title
  (`tests/share-meta.test.ts`). Neither field changes the page, the menu or the cards.
  An optional `pastilles` field adds badges next to the breadcrumb (under the title on a phone):
  `pastilles: [App Terrain, Part au retour du réseau]`. Known values only, listed in
  `src/pastilles.ts`: App Terrain, App Coordination, Admin et Éditeur, Marche sans réseau, Part au
  retour du réseau, Auto-hébergement. The English page carries the same French values; the site
  translates them. `Auto-hébergement` is different: it sits next to the page title and on the page's
  card, and adds a sentence under the header saying the page is only for self-hosting.
- **Self-hosted badge in the text:** `:pastille[Auto-hébergement]` marks a passage that only applies
  to self-hosting, in the same place on the French and English pages:
  - at the end of a heading, before any `{#anchor}`:
    `## Choose the server :pastille[Auto-hébergement] {#choisir-le-serveur}`. The badge stays out of
    the anchor, « On this page » and the search titles;
  - right after the bold title of a limit, with the anchor the limit had before its title was
    shortened: `- **Nothing rings when the app is closed.** :pastille[Auto-hébergement]{#old-anchor} …`;
  - at the start of a paragraph or a bullet: `:pastille[Auto-hébergement] Only messages…`.

  Write « Nothing rings… » with the badge, not « On a self-hosted instance, nothing rings… »
  (`tests/pastilles.test.ts`). An unknown value or another position fails the build. The field
  app help writes « Auto-hébergement : » (« Self-hosted: ») in front of the text instead.
- **Page template**, all in plain Markdown, so `app: true` pages can use it:
  - Images and videos are a link alone on its line. The text in brackets describes the media, the
    text in quotes is the caption:

    ```md
    [The SOS banner on the map](/img/captures/fr/terrain/sos-bandeau.webp "The banner stays on screen.")
    [An SOS comes in, someone takes charge, then it is lifted](/videos/app-coordination/sos.mp4 "19 seconds, no sound.")
    ```

    A file under a `terrain` or `app-terrain` folder shows in a phone frame, any other in a screen
    frame. A video needs its `.jpg` poster. The build fails when a file or poster is missing or the
    bracket text is empty. A phone capture right after a numbered list sits to its right.
  - Numbered lists show as steps. Start an item with a bold line and end it with `\` to put the
    rest on the next line.
  - Under « Limites et problèmes fréquents », each list item that starts with bold becomes a
    collapsible block, the first one open. The bold text is its title. Other items stay bullets.
  - **Pages of questions** (troubleshooting, FAQ): `questions: 2` in the front matter makes every
    level-2 heading a collapsible block holding what follows it, up to the next heading of the
    same level or higher; `questions: 3` does it for level-3 headings and keeps level 2 as section
    titles. The block keeps the heading's anchor, and an address with that anchor opens it.
  - `:::danger` is a one-line red warning, without a title.
  - `:::cartes` around a list: small cards side by side. `:::reperes[Optional title]` around a
    list: two columns, term and explanation. In both, the bold start of each item is the title or
    the term.
  - Plan headings get their icon from the theme, by anchor.
  - **Pages by gestures** (`gestes: true` in the front matter, and `hide_table_of_contents: true`;
    model page: `docs/equipe/moyens-et-equipes.md`). « Côté coordination » and « Côté terrain »
    become two tabs; each level-3 heading becomes a card. Write the card's icon at the start of
    the heading, `### :icone[user-plus] Affecter une personne`, then one sentence, at most five
    numbered steps, an image or video link, and a paragraph starting with `**Exemple.**`. The
    first image of the card sits beside its text, at the top. `::groupe[Préparer]` adds a title
    between cards. `:::details` … `:::` is « Plus de détails », folded, with its `####` headings
    listed under the label; a `####` heading inside keeps an old anchor. A `####` heading outside
    `:::details` fails the build: make it a `###` gesture with its icon and keep its anchor.
    « Sans réseau » and « Limites et problèmes fréquents » items that start with bold become
    folded questions under « En cas de problème »; the first six show, the others wait behind
    « Voir les N autres ». The page draws its own « Dans cette page »: from 1181 px a fixed list
    on the right (the gestures of the open tab by group, then « En cas de problème », the current
    one highlighted), replacing the list of gestures at the top of the tab; under 997 px a bar
    below the top bar with the current section, which opens the same list. Without JavaScript
    neither shows and the list of gestures stays (`src/components/gesture-page.tsx`).
    `tests/gesture-pages.test.ts` fails on a gesture without image or example, or a visible
    paragraph over 40 words; pages not yet moved to this model are listed there.
    `tests/gesture-anchors.test.ts` fails when an anchor of a gesture page disappears or moves to
    another tab or card; a new or deliberately moved anchor goes into
    `tests/gesture-anchors.json`.
  - The code: `src/remark/` (Markdown to blocks, runs before Docusaurus' own plugins),
    `src/components/` and `src/theme/` (how the blocks look), `src/plugins/page-meta-plugin.ts`
    (header data for every page), `src/css/page.css`.
- **Cloud or Self-hosted.** A two-way button in the top bar (a menu on a phone) picks which
  documentation to read. Cloud is the default; the choice is kept in `localStorage` for both
  languages. A page is for self-hosting only when its front matter has
  `pastilles: [Auto-hébergement]`: there is no second list. The built HTML holds both versions;
  a script in `<head>` sets `data-doc-mode` on `<html>` before the page shows (like the dark
  theme), and `src/css/doc-mode.css` hides what the mode doesn't need, with these classes:
  `doc-mode-hide-cloud`, `doc-mode-hide-self`, `doc-mode-show-cloud` and `doc-mode-show-none`
  (shown only without JavaScript). Without JavaScript there is no button and everything shows, with
  the badges. In Cloud mode, the menu has no « Votre serveur », the home page has two paths, the
  previous and next pages skip self-hosting pages, and a self-hosting page opened from a link shows
  a blue banner with « Passer en auto-hébergement » instead of the sentence under its title; the
  mode never changes without a click. In Self-hosted mode, the home page has a third path and the
  « Auto-hébergement » badge next to page titles and on cards is hidden. The logic is in `src/doc-mode.ts` (`tests/doc-mode.test.ts`).
- `src/css/custom.css` — theme: Faufil Coordination colors, Lato for text and Outfit for headings,
  both served from `static/fonts/` (no third-party font service)
- `src/theme/` — small changes to the Docusaurus theme: icons in the menu, breadcrumb on a second
  row under the top bar, « Démarrer » open on the home page, the page template (header, headings,
  « On this page » shown above 1180 px only, previous and next pages as cards, a link to report a
  mistake). Theme texts written for this site are in English in the code and in French in
  `i18n/fr/code.json`.
- `src/pages/` — old addresses that still answer and send to their new page
- `i18n/en/` — English translations (see below)
- `infra/k8s/` + `Dockerfile` + `nginx.conf` — deployment

## English version

The site ships in French and English, and both stay in step. Pages are written in French; every
visible page has its English version at the same path under
`i18n/en/docusaurus-plugin-content-docs/current/`. A PR that changes a page updates its English
version in the same commit.

- **Same headings.** The English page has as many headings as the French one, level by level, in
  the same order. Each English heading carries the anchor of its French heading, so
  `/carte/poi#activer` works on both sites: `## Turn it on {#activer}`. After translating, run
  `node scripts/heading-ids.ts` (from `apps/docs`) to add the anchors.
- **Page plan in English:** "What it's for", "Turn it on", "Coordination side", "Field side",
  "Without a network", "Limits and common problems".
- **App labels** (buttons, screens, tabs, statuses) are copied from
  `packages/i18n/src/locales/en.json`, never translated freely. Links keep their French target.
- **Menus and theme:** `pnpm write-translations --locale en` adds the new sidebar, navbar and footer
  labels to `i18n/en/`, in French; translate them there. It also writes `i18n/en/code.json`, which
  is not needed: delete it. The search box texts for the French site are in `i18n/fr/code.json`.
- Out of scope: hidden folders (`_…`) and the release notes, which are already in English.

`tests/locale-parity.test.ts` fails when a page has no English version, when headings differ, or
when an anchor doesn't match. The `Doc:` line check also asks for the English version of every
French page it names.

## Versioning the documentation

In beta, we keep a single "current" version. To freeze a published version:

```bash
pnpm docusaurus docs:version 1.0
```

## Deployment

The published site is built as a Docker image (`Dockerfile`, `nginx.conf`) and deployed
to the maintainer's cluster whenever `apps/docs/**` or `docs/changelog/user.md` (the
release-notes source) changes on `main`.
