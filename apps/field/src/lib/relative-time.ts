// The phone card's last-send time. The two-unit-only shape this module used
// to hold (seconds, then minutes forever — « Il y a 1447 min » for a day-old ping) is
// gone: it now uses @faufil/domain's escalation, so an old reading reads « 2 h » or « 3 j ».
export {
	type DurationDisplay as RelativeTimeDisplay,
	ageSince as formatRelativeTimeSince,
} from '@faufil/domain'
