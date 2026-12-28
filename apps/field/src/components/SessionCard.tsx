import { DoorOpen, LogOut, Pause, Play } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LeaveOperationConfirmSheet } from './LeaveOperationConfirmSheet'
import { SettingsRow } from './SettingsRow'
import { SignOutConfirmSheet } from './SignOutConfirmSheet'
import { Divider, TitledCard } from './TitledCard'

interface Props {
	// Whether the caller holds a Moyen at all (otherwise the pause has nothing to act on).
	hasAssignment: boolean
	// Whether the Moyen is already `unavailable`: swaps the pause for « Reprendre le suivi ».
	isPaused: boolean
	// The pause waits in the outbox (offline): the row says so until the server has it.
	pauseQueued: boolean
	onPauseNow: () => void
	onResume: () => void
	onLeaveOperation: () => Promise<void>
	onSignOut: () => Promise<void>
}

// « Session » in « Plus », out of ProfileScreen: every exit/return door
// in one card, each naming its own consequence. Pause/Reprise share one slot (never both at
// once), then « Sortir de l'opération » (behind its own confirmation sheet)
// and « Quitter et se déconnecter ».
export function SessionCard({
	hasAssignment,
	isPaused,
	pauseQueued,
	onPauseNow,
	onResume,
	onLeaveOperation,
	onSignOut,
}: Props) {
	const { t } = useTranslation()
	const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false)
	// sign-out confirmed: it wipes every not-yet-sent local write (useSignOut.ts).
	const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false)

	return (
		<>
			<TitledCard title={t('field.profile.sessionSectionTitle')}>
				{hasAssignment && !isPaused ? (
					<>
						<SettingsRow
							icon={Pause}
							title={t('field.profile.pauseNow')}
							description={
								pauseQueued ? t('field.outbox.queued') : t('field.profile.pauseNowSubtitle')
							}
							tone="amber"
							onPress={onPauseNow}
						/>
						<Divider />
					</>
				) : null}
				{isPaused ? (
					<>
						<SettingsRow
							icon={Play}
							title={t('field.profile.resumeNow')}
							description={t('field.profile.resumeNowSubtitle')}
							tone="resume"
							onPress={onResume}
						/>
						<Divider />
					</>
				) : null}
				<SettingsRow
					icon={DoorOpen}
					title={t('field.profile.leaveOperation')}
					description={t('field.profile.leaveOperationSubtitle')}
					tone="neutral"
					onPress={() => setLeaveConfirmOpen(true)}
				/>
				<Divider />
				<SettingsRow
					icon={LogOut}
					title={t('field.profile.signOut')}
					description={t('field.profile.signOutSubtitle')}
					tone="danger"
					onPress={() => setSignOutConfirmOpen(true)}
				/>
			</TitledCard>

			<LeaveOperationConfirmSheet
				visible={leaveConfirmOpen}
				onClose={() => setLeaveConfirmOpen(false)}
				onConfirm={onLeaveOperation}
			/>
			<SignOutConfirmSheet
				visible={signOutConfirmOpen}
				onClose={() => setSignOutConfirmOpen(false)}
				onConfirm={onSignOut}
			/>
		</>
	)
}
