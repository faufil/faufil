import { Plus } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { SheetButton } from './MapSheetParts'

// « Créer mon moyen » for a first Moyen: grey under a list, green when it is
// empty. It goes in the sheet's pinned footer, so a long list never pushes it
// off screen.
export function CreateMyAssetButton({ empty, onPress }: { empty: boolean; onPress: () => void }) {
	const { t } = useTranslation()
	return (
		<SheetButton
			label={t('field.createAsset.open')}
			icon={Plus}
			variant={empty ? 'primary' : 'secondary'}
			onPress={onPress}
		/>
	)
}
