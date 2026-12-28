// What follows a closure by hand, once the status is CLOSED: `operation.update` and the
// block of a trial Organization both go through here.
import { endSoloOutingsOfOperation } from './solo-outing-end'
import { closeToursOfOperation } from './tour-gestures'

// The Tournées close with the Operation.
// And so do its Sorties en solo.
// `actorId` null: the closure is the platform's, not a person's in the Operation.
export async function afterOperationClosed(
	operationId: string,
	actorId: string | null,
): Promise<void> {
	await closeToursOfOperation(operationId, actorId)
	await endSoloOutingsOfOperation(operationId, actorId)
}
