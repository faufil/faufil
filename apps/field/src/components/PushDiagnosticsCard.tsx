import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
	type PushDiagnosticsState,
	getPushDiagnosticsState,
	onPushDiagnosticsStateChange,
	pushDiagnosticsMessageKey,
} from '../lib/notifications/push-diagnostics'
import { InfoRow } from './InfoRow'
import { TitledCard } from './TitledCard'

// Extracted out of DiagnosticsSection: the push pipeline's own state
// (usePushNotifications.ts runs long before and outside this screen), read once and then
// kept live. Entirely self-contained (no props): none of this depends on the caller's own
// screen, only on the device's push state.
export function PushDiagnosticsCard() {
	const { t } = useTranslation()
	const [pushState, setPushState] = useState<PushDiagnosticsState>(getPushDiagnosticsState)

	useEffect(() => {
		setPushState(getPushDiagnosticsState())
		return onPushDiagnosticsStateChange(setPushState)
	}, [])

	const pushStateValue =
		pushState.status === 'registered'
			? t('field.profile.pushStateRegistered', {
					channel: pushState.channel,
					address: pushState.addressPreview,
				})
			: pushState.status === 'error' || pushState.status === 'retrying'
				? t(pushDiagnosticsMessageKey(pushState), { message: pushState.message })
				: t(pushDiagnosticsMessageKey(pushState))

	return (
		<TitledCard title={t('field.profile.pushSectionTitle')}>
			<InfoRow
				label={t('field.profile.pushStateLabel')}
				value={pushStateValue}
				testID="push-state"
			/>
		</TitledCard>
	)
}
