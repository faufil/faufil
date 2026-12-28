import { leaveOperation } from './leave-operation'
import { stopPositionTracking } from './stop-tracking'

// Removed from the Operation while in it: stop the GPS and go back to the list, as
// « Quitter » does, without releasing a Moyen the removal has already ended.
export function leaveRemovedOperation(navigateToPicker: () => void): void {
	void leaveOperation({
		stopTracking: () => stopPositionTracking('access-lost'),
		navigateToPicker,
		releaseMoyen: async () => {},
	})
}
