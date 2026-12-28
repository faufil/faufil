import type { OfflineMapCardState } from '../lib/offline-map-card'
import type { OfflineZoneView } from '../lib/offline-map-zone'
import type { OfflineZoneSheetProps } from './OfflineZoneSheet'

// A zone and the zone sheet's props, for the tests that only need some.
export const DIE = { west: 5.3, south: 44.7, east: 5.46, north: 44.81 }

export const ZONE: OfflineZoneView = {
	bounds: DIE,
	missing: [],
	perimeter: DIE,
	tag: { kind: 'to-download' },
	measured: DIE,
	showDistance: true,
}

export function zoneSheetProps(
	state: OfflineMapCardState,
	overrides: Partial<OfflineZoneSheetProps> = {},
): OfflineZoneSheetProps {
	return {
		visible: true,
		state,
		zone: ZONE,
		position: { lat: 44.75, lon: 5.38 },
		busy: false,
		onBack: jest.fn(),
		onClose: jest.fn(),
		onHeight: jest.fn(),
		onDownload: jest.fn(),
		onUpdate: jest.fn(),
		onRetry: jest.fn(),
		onDelete: jest.fn(() => Promise.resolve()),
		onChooseBasemap: jest.fn(),
		...overrides,
	}
}
