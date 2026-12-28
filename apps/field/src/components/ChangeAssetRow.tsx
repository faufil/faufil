import { ArrowLeftRight } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ChangeAssetSheet } from './ChangeAssetSheet'
import { MeActionRow } from './MeActionRow'

// « Changer de moyen » at the foot of the Moi card (maquette 01). The
// switch is immediate: `useCurrentAssignment` (MainTabs) invalidates `assignment.myCurrent`
// on `assignment.changed`.
export function ChangeAssetRow({ operationId }: { operationId: string }) {
	const { t } = useTranslation()
	const [sheetVisible, setSheetVisible] = useState(false)
	return (
		<>
			<MeActionRow
				icon={ArrowLeftRight}
				label={t('field.changeAsset.openButton')}
				onPress={() => setSheetVisible(true)}
			/>
			<ChangeAssetSheet
				visible={sheetVisible}
				operationId={operationId}
				onClose={() => setSheetVisible(false)}
			/>
		</>
	)
}
