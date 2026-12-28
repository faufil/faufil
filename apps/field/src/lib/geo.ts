// Moved to @faufil/domain so App PC's own dispatch progress bar can reuse the
// exact same formula instead of a third implementation; re-exported here so this
// file's existing call sites (AssetScreen, MapScreen, PoiDestinationSheet) don't
// each need to switch their import source.
export { haversineDistanceMeters } from '@faufil/domain'

// first-pass default, not derived from any existing configurable value
// (no Asset/POI/Zone Type template carries an "arrival radius"); revisit only
// if real usage shows it's poorly calibrated. Moved here from AssetScreen.tsx
// so MapScreen can draw the same radius as a visual arrival-zone circle
// instead of duplicating the constant.
export const ARRIVAL_PROXIMITY_METERS = 50

// Moved to @faufil/domain (it was byte-identical in both apps) and
// re-exported here so this module stays the app's geo entry point.
export { formatDistanceMeters } from '@faufil/domain'

// MissionBanner's ETA label. `~` prefix signals an estimate (same
// spirit as ORS's own routing being a suggestion, not a guarantee — see
// MapScreen's routeSuggestionNotice). Not i18n'd, same precedent as
