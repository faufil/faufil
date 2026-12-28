import { useSoloMenuSheets } from '../hooks/useSoloMenuSheets'
import type { SoloOutingApi } from '../hooks/useSoloOuting'
import { SoloEndConfirm } from './SoloEndConfirmSheet'
import { SoloExtendSheet } from './SoloExtendSheet'
import { SoloEndQueuedNotice, SoloOutingCard } from './SoloOutingCard'
import { SoloOutingMenuSheet } from './SoloOutingMenuSheet'
import { SoloNoNetworkSheet, SoloOutingStartSheet } from './SoloOutingSheets'

interface Props {
	solo: SoloOutingApi
	// Opened by `SoloStartFab`, on the map.
	startOpen: boolean
	onStartClose: () => void
}

// The Sortie en solo card and sheets. Its hook sits in MainTabs (tab switches).
export function SoloOutingSection({ solo, startOpen, onStartClose }: Props) {
	const sheets = useSoloMenuSheets()
	return (
		<>
			{solo.outing ? (
				<SoloOutingCard solo={solo} outing={solo.outing} onOpenOptions={sheets.openMenu} />
			) : solo.endQueued ? (
				<SoloEndQueuedNotice />
			) : null}
			<SoloOutingMenuSheet
				visible={sheets.menuOpen && solo.outing !== null}
				onClose={sheets.closeMenu}
				onDismissed={sheets.onMenuDismissed}
				checkInAt={solo.nextReminderKind === 'check-in' ? solo.nextReminderAt : null}
				plannedEndAt={solo.outing?.plannedEndAt ?? null}
				extension={solo}
				onExtend={() => sheets.openFromMenu('extend')}
				onNoNetwork={() => sheets.openFromMenu('absence')}
				onEnd={() => sheets.openFromMenu('end')}
			/>
			<SoloOutingStartSheet
				visible={startOpen}
				onClose={onStartClose}
				defaults={solo.defaults}
				failure={solo.startFailure}
				onStart={solo.start}
			/>
			<SoloNoNetworkSheet
				visible={sheets.open === 'absence'}
				onClose={sheets.closeSheet}
				failed={solo.announceFailed}
				plannedEndAt={solo.outing?.plannedEndAt ?? null}
				onAnnounce={solo.announceNoNetwork}
			/>
			<SoloEndConfirm open={sheets.open === 'end'} onClose={sheets.closeSheet} solo={solo} />
			<SoloExtendSheet visible={sheets.open === 'extend'} onClose={sheets.closeSheet} solo={solo} />
		</>
	)
}
