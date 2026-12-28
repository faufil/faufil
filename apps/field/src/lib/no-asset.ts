// When this JS bundle started. A `myCurrent` answer older than this was restored
// from the persisted query cache, not received since the app opened.
const APP_STARTED_AT = Date.now()

// The parts of react-query's result for `assignment.myCurrent` this rule reads. `status` is
// `error` once the last read failed, even over older data; `dataUpdatedAt` is when the data
// on hand was received.
export interface MyCurrentAnswer {
	status: 'pending' | 'error' | 'success'
	dataUpdatedAt: number
	data: unknown
}

// Whether « SOS » and « Partir en solo » are hidden for want of a Moyen. Stricter
// than `isAssignmentConfirmedAbsent`: that one turns false during every refetch, and
// `assignment.myCurrent` is refetched every 15 seconds while there is no Moyen, so the
// buttons would blink. Here the last answer stands until a newer one replaces it. In doubt
// the SOS stays: before the first answer since the app opened (a value restored from the
// persisted cache is older than `appStartedAt`), after a failed read, or while an Assignment
// kept on the phone still counts as held.
export function isNoAssetAnswered(
	answer: MyCurrentAnswer,
	assignmentHeld: boolean,
	appStartedAt: number = APP_STARTED_AT,
): boolean {
	if (answer.status !== 'success') return false
	if (answer.dataUpdatedAt < appStartedAt) return false
	if (assignmentHeld) return false
	return answer.data == null
}
