import { useEffect, useState } from 'react'

import type { WorkspaceLayout } from './phone-layout'

// During the Rejeu on a phone, touching a Moyen shows its name and its status at the time
// shown, and nothing else: no sheet, which would leave the Rejeu. Elsewhere, and on the desktop
// (its own popup), the workspace's touch as before.
export function usePhoneReplayTouch(
	layout: WorkspaceLayout,
	isTimeTravel: boolean,
	touchMoyen: (assetId: string) => void,
) {
	const [touchedAssetId, setTouchedAssetId] = useState<string | null>(null)
	const active = layout === 'phone' && isTimeTravel
	useEffect(() => {
		if (!active) setTouchedAssetId(null)
	}, [active])
	return {
		touchedAssetId: active ? touchedAssetId : null,
		onTouch: active
			? (assetId: string) => setTouchedAssetId((current) => (current === assetId ? null : assetId))
			: touchMoyen,
		close: () => setTouchedAssetId(null),
	}
}
