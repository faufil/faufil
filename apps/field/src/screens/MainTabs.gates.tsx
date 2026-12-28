import type { ReactElement } from 'react'

import type { PermissionDisclosureFlow } from '../hooks/usePermissionDisclosureFlow'
import type { TrialProtections } from '../hooks/useTrialProtections'
import { LocationDisclosureScreen } from './LocationDisclosureScreen'
import { NotificationDisclosureScreen } from './NotificationDisclosureScreen'
import { TrialNotificationsScreen } from './TrialNotificationsScreen'

// The full screens that stand in for the tabs, in the order they come: the position and
// notification disclosures, then, in a trial Operation on Android, the wait
// for notifications. `null` once none applies.
export function blockingScreen({
	disclosureFlow,
	trial,
	onChooseAnother,
}: {
	disclosureFlow: PermissionDisclosureFlow
	trial: TrialProtections
	onChooseAnother: () => void
}): ReactElement | null {
	if (disclosureFlow.activeDisclosure === 'location') {
		return <LocationDisclosureScreen onAcknowledge={disclosureFlow.acknowledgeLocation} />
	}
	if (disclosureFlow.activeDisclosure === 'notifications') {
		return (
			<NotificationDisclosureScreen
				onAcknowledge={disclosureFlow.acknowledgeNotifications}
				onLater={disclosureFlow.deferNotifications}
			/>
		)
	}
	if (trial.notificationsRequired) {
		return (
			<TrialNotificationsScreen
				onRecheck={trial.recheckNotifications}
				onChooseAnother={onChooseAnother}
			/>
		)
	}
	return null
}
