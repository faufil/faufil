import { useTranslation } from 'react-i18next'
import type { JoinFailure } from '../lib/choose-asset'
import { fontSize, spacing, themedStyles } from '../theme'
import { AssetTypeSummary } from './AssetTypeSummary'
import type { AvailableAsset } from './AvailableAssetRow'
import { ChangeAssetConfirmView } from './ChangeAssetConfirmView'
import { Text } from './Text'

// Online only, no queue: the Liaison is checked before `mutate`. Also a failed list.
export const FEEDBACK_KEYS = {
	change: {
		offline: 'field.changeAsset.offlineCannotSwitch',
		failed: 'field.changeAsset.switchFailed',
	},
	choose: { offline: 'field.chooseAsset.offline', failed: 'field.chooseAsset.failed' },
}

// The texts of the Moyen sheet's confirmation step, per mode (maquettes 05, 13). Split
// out of ChangeAssetSheet for the size ratchet when « Créer mon moyen » came in.
export function ChangeAssetConfirmStep(props: {
	mode: 'change' | 'choose'
	asset: AvailableAsset
	failure: JoinFailure | null
	isPending: boolean
	onConfirm: () => void
	onCancel: () => void
	onChooseAnother: () => void
	onClose: () => void
}) {
	const { mode, asset, failure } = props
	const styles = useStyles()
	const { t } = useTranslation()
	const copy = mode === 'choose' ? 'field.chooseAsset' : 'field.changeAsset'
	const detail =
		mode === 'choose' ? (
			<AssetTypeSummary asset={asset} />
		) : (
			<Text style={styles.subtitle}>
				{t('field.changeAsset.confirmMessage', { name: asset.name })}
			</Text>
		)
	return (
		<ChangeAssetConfirmView
			title={t(`${copy}.confirmTitle`, { name: asset.name })}
			detail={detail}
			confirmLabel={t(`${copy}.confirm`)}
			feedback={
				failure === 'unavailable'
					? t('field.chooseAsset.unavailable', { name: asset.name })
					: failure && t(FEEDBACK_KEYS[mode][failure])
			}
			unavailable={failure === 'unavailable'}
			isPending={props.isPending}
			onConfirm={props.onConfirm}
			onCancel={props.onCancel}
			onChooseAnother={props.onChooseAnother}
			onClose={props.onClose}
		/>
	)
}

const useStyles = themedStyles((colors) => ({
	subtitle: { fontSize: fontSize.sm, color: colors.mutedForeground, marginBottom: spacing[2] },
}))
