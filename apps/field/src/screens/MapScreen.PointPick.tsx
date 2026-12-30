import { decimalCoordinates, haversineDistanceMeters } from '@faufil/domain'
import { NavigationContext } from '@react-navigation/native'
import { MapPinPlus } from 'lucide-react-native'
import { useContext, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { MapSheet } from '../components/MapSheet'
import { SheetButton, SheetTitle, sheetStyles } from '../components/MapSheetParts'
import { Text } from '../components/Text'
import { distanceAway } from '../lib/distance-away'
import type { LocationReading } from '../lib/location/types'
import { cancelPointPick, finishPointPick, usePointPick } from '../lib/map-point-pick'
import type { AimedPosition } from '../lib/poi-creation-flow'
import type { ScreenPoint } from '../lib/reticle-point'
import { fontSize, themedStyles } from '../theme'

interface Options {
	aim: () => Promise<AimedPosition> // The point under the reticle
	onSheetHeight: (height: number) => void // Keeps the reticle above the sheet
	reticle: ScreenPoint
	lastReading: LocationReading | null
}

function backToMessages(navigation: { navigate: (name: never) => void } | undefined) {
	navigation?.navigate('Messages' as never)
}

// « Choisir sur la carte » (maquette 10): the reticle, the coordinates under it as the
// map moves, « Joindre ce point » and « Annuler ». The map stays usable, the SOS too.
// Back, « Annuler » or leaving the Map joins nothing and returns to Messages.
export function useMapPointPick({ aim, onSheetHeight, reticle, lastReading }: Options) {
	const active = usePointPick().status === 'picking'
	const navigation = useContext(NavigationContext)
	const [aimed, setAimed] = useState<AimedPosition | null>(null)
	const reading = useRef(false) // One `unproject` at a time while the map moves

	const refresh = () => {
		if (reading.current) return
		reading.current = true
		void aim()
			.then(setAimed)
			.finally(() => {
				reading.current = false
			})
	}
	// biome-ignore lint/correctness/useExhaustiveDependencies: read once per pick, then on each move.
	useEffect(() => {
		if (!active) return
		refresh()
		return () => {
			setAimed(null)
			onSheetHeight(0)
		}
	}, [active])
	useEffect(() => navigation?.addListener('blur', cancelPointPick), [navigation])

	// The map's own region handlers, followed by a fresh read of the aimed point.
	function track<E>(handler: (event: E) => void) {
		return (event: E) => {
			handler(event)
			if (active) refresh()
		}
	}
	const cancel = () => {
		cancelPointPick()
		backToMessages(navigation)
	}
	const join = async () => {
		finishPointPick(await aim())
		backToMessages(navigation)
	}
	const sheet = active ? (
		<PointPickSheet
			aimed={aimed}
			lastReading={lastReading}
			onHeight={onSheetHeight}
			onCancel={cancel}
			onAttach={() => void join()}
		/>
	) : null
	// The reticle while picking, or while « Ajouter un POI » aims (`aiming`).
	const shownReticle = (aiming: boolean) => (active || aiming ? reticle : null)
	return { active, track, sheet, reticle: shownReticle }
}

interface SheetProps {
	aimed: AimedPosition | null
	lastReading: LocationReading | null
	onHeight: (height: number) => void
	onCancel: () => void
	onAttach: () => void
}

function PointPickSheet({ aimed, lastReading, onHeight, onCancel, onAttach }: SheetProps) {
	const styles = useStyles()
	const { t, i18n } = useTranslation()
	const distance =
		aimed && lastReading
			? distanceAway(t, haversineDistanceMeters(lastReading, aimed), i18n.language)
			: null
	return (
		<MapSheet visible onClose={onCancel} onHeight={onHeight}>
			<View style={styles.text} testID="point-pick-sheet">
				<SheetTitle>{aimed ? decimalCoordinates(aimed.lat, aimed.lon) : ' '}</SheetTitle>
				{distance ? <Text style={styles.distance}>{distance}</Text> : null}
			</View>
			<View style={sheetStyles.row}>
				<SheetButton
					label={t('common.cancel')}
					variant="secondary"
					onPress={onCancel}
					style={[sheetStyles.rowItem, styles.outlined]}
					testID="point-pick-cancel"
				/>
				<SheetButton
					label={t('field.messages.place.attachPoint')}
					variant="primary"
					icon={MapPinPlus}
					onPress={onAttach}
					style={styles.join}
					testID="point-pick-attach"
				/>
			</View>
		</MapSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	text: { gap: 2 },
	distance: { fontSize: fontSize.sm, color: colors.mutedForeground },
	// The mockup's « Annuler » is outlined, beside the action rather than under it.
	outlined: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
	join: { flex: 1.6 },
}))
