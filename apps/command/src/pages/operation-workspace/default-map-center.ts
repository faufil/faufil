// Where the map opens with no `lat`/`lon` in the URL and nothing to frame: all of
// France, aimed at no city. Also where a new placement or POI drops while the map has not
// reported its center yet (`viewportCenter`), which is then the center on screen.
export const DEFAULT_MAP_CENTER = { lat: 46.6, lon: 2.4 }
export const DEFAULT_MAP_ZOOM = 5
