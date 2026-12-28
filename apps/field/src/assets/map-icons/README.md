# Map icon sprites

SDF (`sdf: true` on MapLibre's `Images` component) sprites for `MapScreen.tsx`'s
marker `SymbolLayer`s: one plain
white-on-transparent shape per icon, tinted per-feature via `iconColor` at
render time, not one PNG per color/rotation combination.

- `self-marker-arrow.png`/`self-marker-dot.png` — the self-position marker.
- `offline-zone-hatch.png` (with `@2x` and `@3x`) — the hatching of the missing part of the
  offline map's zone, a `fill-pattern`, not SDF. MapLibre draws a pattern at its
  asset's scale: without the `@2x`/`@3x` files the stripes are 3 times too thin on a phone.
  `rsvg-convert -w 20 -h 20 offline-zone-hatch.svg -o offline-zone-hatch.png`, then `-w 40 -h 40`
  into `offline-zone-hatch@2x.png` and `-w 60 -h 60` into `offline-zone-hatch@3x.png`.
- `tour-leg-arrow.png` — the arrows along a planned leg of the Tournée, SDF:
  `rsvg-convert -w 64 -h 64 tour-leg-arrow.svg -o tour-leg-arrow.png`.
- `poi-*.png` — every `IconName` a POI Type can carry (`@faufil/domain`'s
  `ICON_NAMES`), plus `teammate-dot.png` for a teammate's fixed marker shape.

Regenerate the full `poi-*`/`teammate-dot` set with
`node apps/field/scripts/generate-marker-icon-sprites.mjs` — it reads each
icon's shape directly out of the installed `lucide-react-native` package (no
manual per-icon transcription) and shells out to `rsvg-convert` for each one.
The icons Lucide doesn't ship come from
`packages/domain/src/icon-nodes/extra-icon-nodes.json` (Tabler copies, see
`LICENSE-tabler.txt`, and fifteen drawn for this project). Then list every sprite in
`apps/field/src/lib/marker-images.ts`.

The two `self-marker-*` sprites predate that script and were hand-generated
with `rsvg-convert` directly — **not** ImageMagick's `convert`/`magick` (its
built-in SVG delegate silently drops stroke-only paths, confirmed broken for
Lucide's `Navigation2` glyph):

```sh
rsvg-convert -w 64 -h 64 self-marker-arrow.svg -o self-marker-arrow.png
rsvg-convert -w 64 -h 64 self-marker-dot.svg -o self-marker-dot.png
```
