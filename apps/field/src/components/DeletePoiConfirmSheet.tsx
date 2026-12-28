import { Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { MapSheet } from './MapSheet'
import { SheetConfirm } from './MapSheetParts'

interface Props {
	poi: { name: string } | null
	isPending: boolean
	// Why the deletion didn't go through (no Liaison, or a server refusal).
	feedbackKey: string | null
	onConfirm: () => void
	onCancel: () => void
}

// The naming confirmation before a POI is deleted for every team (planche 24).
export function DeletePoiConfirmSheet({ poi, isPending, feedbackKey, onConfirm, onCancel }: Props) {
	const { t } = useTranslation()
	return (
		<MapSheet visible={!!poi} onClose={onCancel}>
			<SheetConfirm
				title={t('field.poiDelete.title', { name: poi?.name ?? '' })}
				message={t('field.poiDelete.message')}
				confirmLabel={t('field.poiDelete.confirm')}
				confirmVariant="danger"
				confirmIcon={Trash2}
				cancelLabel={t('field.poiDelete.cancel')}
				submitting={isPending}
				feedback={feedbackKey ? t(feedbackKey) : null}
				onConfirm={onConfirm}
				onCancel={onCancel}
			/>
		</MapSheet>
	)
}
