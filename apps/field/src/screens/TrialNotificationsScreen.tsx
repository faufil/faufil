import { useTranslation } from 'react-i18next'
import { Linking } from 'react-native'

import { DisclosureScreen } from '../components/DisclosureScreen'
import {
	getNotificationPermissionStatus,
	requestNotificationPermission,
} from '../lib/notifications'

interface Props {
	onRecheck: () => void
	onChooseAnother: () => void
}

// Android, a trial Operation, a role that shares its position. The Operation's
// notification is what shows the tracking on this phone, so entering waits for
// notifications. Asks the system first; once refused, only the settings can allow them.
// The status is read again when the person comes back (useTrialProtections).
export function TrialNotificationsScreen({ onRecheck, onChooseAnother }: Props) {
	const { t } = useTranslation()

	async function allow() {
		await requestNotificationPermission()
		if ((await getNotificationPermissionStatus()) !== 'granted') await Linking.openSettings()
		onRecheck()
	}

	return (
		<DisclosureScreen
			title={t('field.trialNotifications.title')}
			body={t('field.trialNotifications.body')}
			continueLabel={t('field.trialNotifications.allow')}
			laterLabel={t('field.trialNotifications.chooseAnother')}
			onContinue={() => void allow()}
			onLater={onChooseAnother}
		/>
	)
}
