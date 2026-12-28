# `@faufil/i18n`

i18next setup shared by `@faufil/command` (react-i18next) and `@faufil/field` (react-i18next
too: bare React Native, not Expo): the same library runs on both. Translation files ship
inside each app, with no third-party translation service, so they work off-grid.

`src/locales/fr.json` and `en.json` grow feature by feature with the rest of the code.
Every string added to an app gets its key in **both** files at the same time: no hard-coded
text.

## The `glossary.*` namespace

`glossary.*` holds the user-facing definition of the domain notions whose
consequence is not visible on screen (forbidden Zone, routing profile, Freshness, Pause,
Operation role values). Everything else (`workspace.*`, `field.*`, …) is
ordinary screen copy.

- **One key per notion, never one per screen**: a single entry to fix if the definition
  changes.
- Each entry has exactly two fields: `term` (the displayed label) and `body` (two to four
  sentences that include the consequence, not a paraphrase of the word).
- **`glossary.*` follows the domain, never the reverse.** It restates a notion that
  already exists in the code (`packages/domain`) in the user's words; it does not invent
  one. A disagreement found while writing an entry is raised in an issue, not settled
  here.
- Read only by Faufil Coordination's `HelpHint` (`term=…`,
  `apps/command/src/components/ui/help-hint.tsx`), never directly by a screen. Faufil
  Terrain has no contextual help and does not read it.
