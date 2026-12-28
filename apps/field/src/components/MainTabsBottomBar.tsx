import { BottomTabBar, type BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { useQueryClient } from '@tanstack/react-query'
import { Linking } from 'react-native'

import type { SoloOutingApi } from '../hooks/useSoloOuting'
import type { SosApi } from '../hooks/useSos'
import { retryLiaison } from '../lib/retry-liaison'
import type { StatusBannerKind } from '../lib/status-banners'
import { UnderMapSheet } from './MapSheetPortal'
import { SoloOutingSection } from './SoloOutingSection'
import { SosBanner } from './SosBanner'
import { SosLiftedNotice } from './SosLiftedNotice'
import { StatusBanner } from './StatusBanner'

interface Props {
	tabBarProps: BottomTabBarProps
	sos: SosApi
	solo: SoloOutingApi
	soloStartOpen: boolean
	onSoloStartClose: () => void
	statusKinds: StatusBannerKind[]
	liaisonDownForMs: number | null
	onResume: () => void
}

// SOS banner, status banner, Sortie en solo, tabs; inert under a map sheet.
export function MainTabsBottomBar({
	tabBarProps,
	sos,
	solo,
	soloStartOpen,
	onSoloStartClose,
	statusKinds,
	liaisonDownForMs,
	onResume,
}: Props) {
	const queryClient = useQueryClient()
	return (
		<UnderMapSheet state={tabBarProps.state}>
			<SosBanner
				view={sos.view}
				liftFailed={sos.liftFailed}
				onLift={(id) => void sos.lift(id)}
				onDismissRefused={(entryId) => void sos.dismissRefused(entryId)}
			/>
			{sos.liftedNotice.shown && <SosLiftedNotice onDismiss={sos.liftedNotice.dismiss} />}
			<StatusBanner
				kinds={statusKinds}
				liaisonDownForMs={liaisonDownForMs}
				onRetryLiaison={() => retryLiaison(queryClient)}
				onAllowLocation={() => void Linking.openSettings()}
				onResume={onResume}
				soloEndedByClosure={solo.endedByClosure}
			/>
			<SoloOutingSection solo={solo} startOpen={soloStartOpen} onStartClose={onSoloStartClose} />
			<BottomTabBar {...tabBarProps} />
		</UnderMapSheet>
	)
}
