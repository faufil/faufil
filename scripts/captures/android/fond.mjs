// Change le fond de carte : node fond.mjs ign-plan
import { find, tap } from './outils.mjs'
await tap('#map-settings-trigger', 1); await tap(`#map-display-basemap-${process.argv[2]}`, 1); await tap('#map-display-close', 2)
