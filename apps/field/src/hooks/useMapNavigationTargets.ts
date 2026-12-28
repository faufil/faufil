import { useState } from 'react'

import type { MainTabParamList } from '../navigation'

export interface LocatedAsset {
	id: string
	name: string
	crewUserIds: string[]
}

export interface LocatedPoi {
	id: string
	lat: number
	lon: number
}

export interface MapNavigationTargets {
	// Currently focused bottom tab, surfaced from the Tab.Navigator's own `state`
	// event into React state so the two notification hooks (useMessageNotifications,
	// usePoiArrivalNotification) can suppress an alert that targets whichever tab is
	// already on screen.
	activeTab: keyof MainTabParamList
	// The last non-Profile tab, so a feedback submitted from the
	// "Plus"/Profile tab reports the screen the tester actually came from ("was on the
	// Map"), not "More".
	reportedRoute: keyof MainTabParamList
	// "localiser sur la carte": read from the roster on the "Moi" tab and
	// consumed by the Map tab, so it has to survive whichever of the two isn't
	// currently mounted.
	locatedAsset: LocatedAsset | null
	// Same cross-tab precedent as locatedAsset, for PoiDestinationSheet's own
	// "Localiser" when triggered from the "Moi" tab.
	locatedPoi: LocatedPoi | null
	// Called from the Tab.Navigator's own `screenListeners.state` handler on every
	// focus change.
	onTabFocus: (name: keyof MainTabParamList) => void
	// Leaving the Map tab clears both located targets, so a later,
	// unrelated visit doesn't resurrect a stale pill/camera jump from an earlier
	// "Carte"/"Localiser" tap the user has long since moved on from.
	clearLocatedTargets: () => void
	locateAsset: (asset: LocatedAsset) => void
	locatePoi: (poi: LocatedPoi) => void
}

// Extracted from MainTabs.tsx — the cross-tab "which tab is focused, and what
// should the Map tab jump to/center on" state, owned at this level (not inside a single
// tab screen) for the same reason `usePositionTracking`/`useFieldOutbox` are: it must
// survive switching tabs.
export function useMapNavigationTargets(): MapNavigationTargets {
	const [locatedAsset, setLocatedAsset] = useState<LocatedAsset | null>(null)
	const [locatedPoi, setLocatedPoi] = useState<LocatedPoi | null>(null)
	const [activeTab, setActiveTab] = useState<keyof MainTabParamList>('Map')
	const [reportedRoute, setReportedRoute] = useState<keyof MainTabParamList>('Map')

	return {
		activeTab,
		reportedRoute,
		locatedAsset,
		locatedPoi,
		onTabFocus: (name) => {
			setActiveTab(name)
			if (name !== 'More') setReportedRoute(name)
		},
		clearLocatedTargets: () => {
			setLocatedAsset(null)
			setLocatedPoi(null)
		},
		locateAsset: setLocatedAsset,
		locatePoi: setLocatedPoi,
	}
}
