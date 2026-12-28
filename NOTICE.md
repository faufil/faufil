# NOTICE

Faufil is released under the GNU Affero General Public License v3.0 or later (see
[`LICENSE`](LICENSE) and [`LICENSING.md`](LICENSING.md)). The pages, screenshots and
videos of the public documentation are under Creative Commons Attribution-ShareAlike 4.0
International (see [`apps/docs/LICENSE.md`](apps/docs/LICENSE.md)); the code of the
documentation site and the help built into the field app stay under the AGPL. Neither
licence changes the terms of the third-party material below, including the fonts, icons
and map backgrounds visible in the documentation's screenshots. This file lists the
third-party components and data that this repository redistributes or that a build
depends on, with the licence and the attribution each one requires. Dependencies
installed from npm keep their own licence files in `node_modules`.

## Assets redistributed in this repository

### Lucide icons (ISC)

The map marker sprites in `apps/field/src/assets/map-icons/` (`poi-*.svg`, `poi-*.png`,
`self-marker-arrow.*`) are generated from the [Lucide](https://lucide.dev) icon set by
`apps/field/scripts/generate-marker-icon-sprites.mjs`.

Copyright (c) 2026 Lucide Icons and Contributors. ISC licence. Some icons derive from
Feather (Copyright (c) 2013-present Cole Bemis, MIT licence). The full text of both
licences is in
[`apps/field/src/assets/map-icons/LICENSE-lucide.txt`](apps/field/src/assets/map-icons/LICENSE-lucide.txt).

The Android notification badges in `apps/field/android/app/src/main/res/drawable-nodpi/`
(`notification_badge_*.png`) are drawn from the same icon set by
`apps/field/scripts/generate-notification-assets.mjs`, under the same licence.

The public documentation copies the drawings of the icons it uses into
`apps/docs/src/icons/lucide.ts`, with the same licence text next to them in
[`apps/docs/src/icons/LICENSE-lucide.txt`](apps/docs/src/icons/LICENSE-lucide.txt).

### Tabler Icons (MIT)

29 icon drawings are copied from [Tabler Icons](https://tabler.io/icons): eleven from 3.61.0
(fire hydrant, two flags, crane, 4x4, fire truck, bulldozer, speedboat, jet ski, helipad,
parachute), and eighteen more from the same outline set (U-turn, stretcher, SOS, ladder, stop
hand, diver, snowboarder, windsock, campfire, mushroom, deer, horse, pig, bat, butterfly, flood,
wind turbine, pipeline). They live in `packages/domain/src/icon-nodes/extra-icon-nodes.json`, are drawn by
both apps, and are turned into map marker sprites in `apps/field/src/assets/map-icons/`.

Copyright (c) 2020-2026 Paweł Kuna. MIT licence. The full text sits next to the drawings
and the sprites:

- [`packages/domain/src/icon-nodes/LICENSE-tabler.txt`](packages/domain/src/icon-nodes/LICENSE-tabler.txt)
- [`apps/field/src/assets/map-icons/LICENSE-tabler.txt`](apps/field/src/assets/map-icons/LICENSE-tabler.txt)

### Outfit font (SIL OFL 1.1)

Copyright 2021 The Outfit Project Authors (<https://github.com/Outfitio/Outfit-Fonts>).
Licensed under the SIL Open Font License, Version 1.1. The licence text sits next to
each copy:

- `apps/field/assets/fonts/OFL.txt` and `apps/field/android/app/src/main/assets/fonts/OFL.txt`
- `apps/docs/static/fonts/OFL.txt`
- `scripts/brand-fonts/OFL.txt` (used to draw the launch image, not shipped in the app)

The font files are not sold on their own. The Reserved Font Name rules of the OFL apply
if you modify them.

### Lato font (SIL OFL 1.1)

Copyright (c) 2010-2011 by tyPoland Lukasz Dziedzic (<https://www.latofonts.com>), with
Reserved Font Name "Lato". Licensed under the SIL Open Font License, Version 1.1. App
Coordination bundles it through the `@fontsource/lato` package, whose `LICENSE` file
carries the licence text. App Terrain ships `Lato-Regular.ttf` and `Lato-Bold.ttf`
unmodified, from the `ofl/lato` folder of `google/fonts`, with the licence text in
`apps/field/assets/fonts/OFL.txt` and `apps/field/android/app/src/main/assets/fonts/OFL.txt`.
The public documentation serves the regular and bold WOFF2 files of `@fontsource/lato` 5.3.1
(latin and latin-ext) from `apps/docs/static/fonts/`, with the licence text in
`apps/docs/static/fonts/OFL-lato.txt`.

The font files are not sold on their own. The Reserved Font Name rules of the OFL apply
if you modify them.

## Proprietary component

### Transistorsoft Background Geolocation (`react-native-background-geolocation`)

The field app (`apps/field`) uses the Transistorsoft background geolocation SDK for
position tracking. It is **proprietary** and is not covered by the AGPL. The repository
contains only the JavaScript bindings declared as a dependency, not a licence key.

- A release build of the field app needs a licence key bought from Transistorsoft,
  supplied through your own build configuration (the key is different on Android and
  iOS). The repository contains no key.
- You must acquire this licence yourself, under Transistorsoft's terms, before you build
  and distribute a release of the field app.
- Because of this dependency, the field app cannot be built from free software alone.
  The server, the command centre and the shared packages do not depend on it.

## Map data and tile sources

Faufil does not bundle map data. The app and the command centre request tiles from the
sources below, which each require the attribution shown. Their terms of use limit bulk
downloading: offline packs must never fetch tiles in bulk from the sources marked
restricted.

| Source | Data licence / terms | Attribution | Notes |
| --- | --- | --- | --- |
| OpenFreeMap | Vector tiles from OpenStreetMap data (ODbL) | © OpenFreeMap © OpenMapTiles, data © OpenStreetMap contributors | Default, no key |
| OSM-France tiles | ODbL data, service terms | © OpenStreetMap contributors, tiles OSM France | Restricted |
| IGN (Géoplateforme) | Etalab Open Licence 2.0 for open layers | © IGN | Check the terms of each layer |
| Esri World Imagery | Esri terms of use | Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community | Restricted |
| OpenTopoMap | CC-BY-SA 3.0 | Map data © OpenStreetMap contributors, SRTM, map style © OpenTopoMap (CC-BY-SA) | Restricted |

## Name and logo

Faufil is a filed trademark. The name and logo are not covered by the AGPL nor by CC-BY-SA 4.0. A trademark
policy will be published separately.
