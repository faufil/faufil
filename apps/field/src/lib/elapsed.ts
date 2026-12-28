// Moved to @faufil/domain so there is a single home for duration logic. Re-exported
// here rather than updating every import: this module's name is what the Operation picker
// reads as, and its rendering is unchanged (two units, « 1 h 30 min »).
export { type ElapsedDisplay, formatElapsedSince } from '@faufil/domain'
