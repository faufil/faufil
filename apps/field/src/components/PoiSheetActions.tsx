import type { LucideIcon } from 'lucide-react-native'
import { Check, Clock, Navigation } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { fontFamily, themedStyles, useTheme } from '../theme'
import { SheetButton, SheetConfirm, sheetStyles } from './MapSheetParts'
import { PoiTourActions, type PoiTourBuilder } from './PoiTourActions'
import { Text } from './Text'

interface TripProps {
	trip: { acknowledgedAt: string | null; arrivedAt: string | null }
	arrivalPending: boolean
	arriveSubmitting: boolean
	onArrive: () => void
	// « Naviguer » on the map, « Localiser » from the « Moi » tab.
	secondary: { label: string; icon: LucideIcon; onPress: () => void } | null
	// « Annuler le trajet », absent without the right.
	onUnassign: (() => void) | null
	unassignSubmitting: boolean
}

// The trip sheet's actions (planches 12 and 15).
export function TripActions({
	trip,
	arrivalPending,
	arriveSubmitting,
	onArrive,
	secondary,
	onUnassign,
	unassignSubmitting,
}: TripProps) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<>
			{arrivalPending && (
				<View style={styles.pending} testID="poi-arrival-pending">
					<Clock size={20} color={colors.warningText} />
					<Text style={styles.pendingText}>{t('field.destination.arrivalPending')}</Text>
				</View>
			)}
			{/* « Je suis arrivé » waits for the trip to be acknowledged. */}
			{!arrivalPending && !trip.arrivedAt && (
				<View style={sheetStyles.row}>
					{trip.acknowledgedAt && (
						<SheetButton
							label={t('field.destination.arrive')}
							variant="primary"
							icon={Check}
							submitting={arriveSubmitting}
							onPress={onArrive}
							style={sheetStyles.rowItem}
						/>
					)}
					{secondary && (
						<SheetButton
							label={secondary.label}
							variant="secondary"
							icon={secondary.icon}
							onPress={secondary.onPress}
							style={sheetStyles.rowItem}
						/>
					)}
				</View>
			)}
			{onUnassign && (
				<SheetButton
					label={t('field.destination.unassign')}
					variant="link"
					disabled={unassignSubmitting}
					onPress={onUnassign}
				/>
			)}
		</>
	)
}

interface OtherPoiProps {
	operationId: string
	poiId: string
	assetId: string
	submitting: boolean
	onGoThere: () => void
	tourBuilder?: PoiTourBuilder
}

// Another POI's actions (planche 14). « Ajouter à la tournée » goes through the same
// door as « Y aller ».
export function OtherPoiActions({
	operationId,
	poiId,
	assetId,
	submitting,
	onGoThere,
	tourBuilder,
}: OtherPoiProps) {
	const { t } = useTranslation()
	return (
		<>
			<SheetButton
				label={t('field.destination.goThere')}
				variant="primary"
				icon={Navigation}
				submitting={submitting}
				onPress={onGoThere}
				testID="poi-go-there"
			/>
			<PoiTourActions {...{ operationId, poiId, assetId }} builder={tourBuilder} />
		</>
	)
}

interface ConfirmationProps {
	confirming: 'unassign' | 'switch'
	poiName: string
	// The POI of the trip in progress, which « Y aller » would abandon.
	tripPoiName: string
	unassignSubmitting: boolean
	onUnassign: () => void
	onSwitch: () => void
	onBack: () => void
}

// « Annuler le trajet » never fires on first tap (planche 13), and « Y aller »
// during a trip ends that trip, so nothing changes before this answer (planche 24).
export function PoiSheetConfirmation({
	confirming,
	poiName,
	tripPoiName,
	unassignSubmitting,
	onUnassign,
	onSwitch,
	onBack,
}: ConfirmationProps) {
	const { t } = useTranslation()
	if (confirming === 'unassign') {
		return (
			<SheetConfirm
				title={t('field.destination.unassignConfirmTitle', { name: poiName })}
				message={t('field.destination.unassignConfirmMessage')}
				confirmLabel={t('field.destination.unassign')}
				confirmVariant="danger"
				cancelLabel={t('field.destination.unassignConfirmCancel')}
				submitting={unassignSubmitting}
				onConfirm={onUnassign}
				onCancel={onBack}
			/>
		)
	}
	return (
		<SheetConfirm
			title={t('field.destination.switchConfirmTitle', { name: tripPoiName })}
			message={t('field.destination.switchConfirmMessage', { name: poiName })}
			confirmLabel={t('field.destination.goThere')}
			confirmVariant="primary"
			confirmIcon={Navigation}
			cancelLabel={t('field.destination.switchConfirmCancel', { name: tripPoiName })}
			onConfirm={onSwitch}
			onCancel={onBack}
		/>
	)
}

const useStyles = themedStyles((colors) => ({
	pending: {
		minHeight: 52,
		paddingHorizontal: 14,
		borderRadius: 12,
		backgroundColor: colors.warningSurface,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
	},
	pendingText: {
		flex: 1,
		fontSize: 15,
		fontFamily: fontFamily.semibold,
		color: colors.warningText,
	},
}))
