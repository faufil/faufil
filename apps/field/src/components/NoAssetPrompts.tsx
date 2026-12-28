import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { MAP_BOTTOM_ROW_PX as ROW_BOTTOM } from '../lib/map-chrome-layout'
import { fontFamily, fontSize, radius, shadow, spacing, themedStyles } from '../theme'
import { useChooseAsset } from './ChooseAssetProvider'
import { Text } from './Text'
import { TitledCard } from './TitledCard'

// What a person without a Moyen sees, by `NoAssetPrompt` (lib/choose-asset.ts):
// « Choisir un moyen » when self-service is on, « Demandez au Coordinateur » when it is off,
// and only « Aucun moyen affecté. » for an Observateur (maquettes 01 to 03, 10 to 12).

function ChooseButton({ wide = false }: { wide?: boolean }) {
	const styles = useStyles()
	const { t } = useTranslation()
	const { open } = useChooseAsset()
	return (
		<TouchableOpacity
			style={[styles.button, wide ? styles.wide : styles.pill]}
			onPress={open}
			accessibilityRole="button"
			testID="choose-asset"
		>
			<Text style={styles.buttonText}>{t('field.chooseAsset.open')}</Text>
		</TouchableOpacity>
	)
}

// The Map's bottom slot, where « Partir en solo » sits once a Moyen is held. Shown only
// once the server answered « no Moyen »; while loading the map says so.
export function NoAssetMapPrompt() {
	const styles = useStyles()
	const { t } = useTranslation()
	const { noAsset, prompt } = useChooseAsset()
	if (!noAsset) return null
	return (
		<View style={styles.mapSlot} pointerEvents="box-none">
			{prompt === 'choose' ? (
				<ChooseButton />
			) : (
				<View style={styles.notice}>
					<Text style={styles.noticeText}>
						<Text style={styles.lead}>{t('field.chooseAsset.mapAskCoordoLead')}</Text>
						{prompt === 'askCoordo' && ` ${t('field.chooseAsset.mapAskCoordo')}`}
					</Text>
				</View>
			)}
		</View>
	)
}

// « Moi », card « Votre affectation ».
export function NoAssetMeCard() {
	const styles = useStyles()
	const { t } = useTranslation()
	const { prompt } = useChooseAsset()
	return (
		<TitledCard title={t('field.asset.assignmentSectionTitle')}>
			{prompt === 'choose' ? (
				<View style={styles.meChoose}>
					<Text style={styles.meTitle}>{t('field.chooseAsset.meTitle')}</Text>
					<ChooseButton wide />
				</View>
			) : (
				<Text style={styles.meText}>
					{t(prompt === 'askCoordo' ? 'field.chooseAsset.meAskCoordo' : 'field.chooseAsset.none')}
				</Text>
			)}
		</TitledCard>
	)
}

// Messages, in place of the composer.
export function NoAssetComposerNotice() {
	const styles = useStyles()
	const { t } = useTranslation()
	const { prompt } = useChooseAsset()
	const key = {
		choose: 'field.chooseAsset.messagesChoose',
		askCoordo: 'field.chooseAsset.messagesAskCoordo',
		none: 'field.chooseAsset.none',
	}[prompt]
	return (
		<View style={styles.composerNotice}>
			<Text style={styles.composerText}>{t(key)}</Text>
			{prompt === 'choose' && <ChooseButton wide />}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	button: {
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: colors.primary,
	},
	pill: { height: 48, paddingHorizontal: spacing[6], borderRadius: 24, ...shadow.md },
	wide: { alignSelf: 'stretch', paddingVertical: spacing[3], borderRadius: radius.md },
	buttonText: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
		color: colors.primaryForeground,
	},
	mapSlot: {
		position: 'absolute',
		left: spacing[4],
		right: spacing[4],
		bottom: ROW_BOTTOM,
		alignItems: 'center',
	},
	notice: {
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[4],
		borderRadius: 24,
		backgroundColor: colors.card,
		...shadow.md,
	},
	noticeText: { fontSize: fontSize.sm, color: colors.foreground, textAlign: 'center' },
	lead: { fontFamily: fontFamily.bold },
	meChoose: { gap: spacing[3] },
	meTitle: { fontSize: fontSize.base, fontFamily: fontFamily.semibold, color: colors.foreground },
	meText: { fontSize: fontSize.base, color: colors.foreground },
	composerNotice: {
		padding: spacing[3],
		gap: spacing[2],
		alignItems: 'center',
		borderTopWidth: 1,
		borderTopColor: colors.border,
	},
	composerText: { fontSize: fontSize.sm, color: colors.mutedForeground, textAlign: 'center' },
}))
