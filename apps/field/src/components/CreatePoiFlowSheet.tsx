import type { IconName } from '@faufil/domain'
import { Check } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import type { PoiTypeOption } from '../lib/poi-creation-flow'
import { MapSheet } from './MapSheet'
import { PoiForm } from './PoiForm'

// The creation sheet. Everything here is local until « Créer »: that button is
// the flow's first and only server call. A map sheet without a veil (planche 20),
// raised with the keyboard so neither the name nor « Créer » goes under it.

interface Props {
	visible: boolean
	poiType: (PoiTypeOption & { icon: IconName }) | null
	name: string
	dangerous: boolean
	isPending: boolean
	onChangeName: (name: string) => void
	onChangeDangerous: (dangerous: boolean) => void
	onRequestTypeChange: () => void
	onSubmit: () => void
	onClose: () => void
}

export function CreatePoiFlowSheet({
	visible,
	poiType,
	name,
	dangerous,
	isPending,
	onChangeName,
	onChangeDangerous,
	onRequestTypeChange,
	onSubmit,
	onClose,
}: Props) {
	const { t } = useTranslation()
	return (
		// Closing writes nothing: there is no draft on the server to clean up.
		<MapSheet visible={visible && poiType !== null} onClose={onClose} followsKeyboard>
			{poiType && (
				<PoiForm
					title={t('field.poiForm.createTitle')}
					poiType={poiType}
					name={name}
					dangerous={dangerous}
					submitLabel={t('field.poiForm.create')}
					submitIcon={Check}
					submitting={isPending}
					onChangeName={onChangeName}
					onChangeDangerous={onChangeDangerous}
					onChangeType={onRequestTypeChange}
					onSubmit={onSubmit}
					onCancel={onClose}
				/>
			)}
		</MapSheet>
	)
}
