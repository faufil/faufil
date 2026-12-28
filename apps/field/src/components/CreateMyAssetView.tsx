import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Truck } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity, View } from 'react-native'

import { useFieldSession } from '../hooks/useFieldSession'
import { useLiaisonState } from '../hooks/useLiaison'
import { classifyListFailure } from '../lib/choose-asset'
import { initialAssetTypeId } from '../lib/create-my-asset'
import { ICON_COMPONENTS } from '../lib/icons'
import { useTRPC } from '../lib/trpc'
import { fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { AssetTypeChoiceList } from './AssetTypeChoiceList'
import { SheetButton } from './MapSheetParts'
import { SheetStepTitleBar } from './SheetStepTitleBar'
import { Text, TextInput } from './Text'

const FEEDBACK_KEYS = { offline: 'field.chooseAsset.offline', failed: 'field.createAsset.failed' }

// « Créer mon moyen » (maquettes 06, 07, 13): a name and a Type, then the
// server creates a temporary Moyen and assigns the person to it. The Type list
// replaces the form in the same sheet; what was typed stays through a failure.
export function CreateMyAssetView(props: {
	operationId: string
	onBack: () => void
	onClose: () => void
	onCreated: () => void
}) {
	const { operationId } = props
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const offline = useLiaisonState(true).status === 'lost'
	const sessionName = useFieldSession().session?.user.name ?? ''
	const [name, setName] = useState(sessionName) // prefilled once, then the person's own
	const [typeId, setTypeId] = useState<string | null>(null)
	const [pickingType, setPickingType] = useState(false)
	const [failure, setFailure] = useState<'offline' | 'failed' | null>(null)

	const { data: types = [], isPending } = useQuery(
		trpc.assetType.list.queryOptions({ operationId }),
	)
	const chosenTypeId = typeId ?? initialAssetTypeId(types)
	const chosenType = types.find((type) => type.id === chosenTypeId)
	const createMine = useMutation(
		trpc.assignment.createMine.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({
					queryKey: trpc.assignment.myCurrent.queryKey({ operationId }),
				})
				props.onCreated()
			},
		}),
	)

	function submit() {
		setFailure(null)
		if (!chosenTypeId) return
		if (offline) return setFailure('offline')
		createMine.mutate(
			{ operationId, name: name.trim(), assetTypeId: chosenTypeId },
			{ onError: (error) => setFailure(classifyListFailure(error)) },
		)
	}

	if (pickingType) {
		return (
			<>
				<SheetStepTitleBar
					title={t('field.createAsset.type')}
					onBack={() => setPickingType(false)}
					onClose={props.onClose}
				/>
				<AssetTypeChoiceList
					types={types}
					selectedId={chosenTypeId}
					onSelect={(id) => {
						setTypeId(id)
						setPickingType(false)
					}}
				/>
			</>
		)
	}

	const TypeIcon = (chosenType && ICON_COMPONENTS[chosenType.icon]) || Truck
	return (
		<>
			<SheetStepTitleBar
				title={t('field.createAsset.title')}
				onBack={props.onBack}
				onClose={props.onClose}
			/>
			<View style={styles.form}>
				<View style={styles.field}>
					<Text style={styles.label}>{t('field.createAsset.name')}</Text>
					<TextInput
						style={styles.input}
						value={name}
						onChangeText={setName}
						accessibilityLabel={t('field.createAsset.name')}
						maxLength={120}
					/>
				</View>
				<View style={styles.field}>
					<Text style={styles.label}>{t('field.createAsset.type')}</Text>
					{isPending ? (
						<ActivityIndicator color={colors.primary} />
					) : (
						<TouchableOpacity
							style={[styles.input, styles.select]}
							onPress={() => setPickingType(true)}
							disabled={types.length === 0}
							accessibilityRole="button"
							accessibilityLabel={`${t('field.createAsset.type')}, ${chosenType?.name ?? ''}`}
						>
							<TypeIcon size={24} color={colors.primaryStrong} />
							<Text style={styles.selectText}>{chosenType?.name}</Text>
							<ChevronDown size={24} color={colors.mutedIcon} />
						</TouchableOpacity>
					)}
				</View>
				{failure && (
					<Text style={styles.feedback} accessibilityLiveRegion="polite">
						{t(FEEDBACK_KEYS[failure])}
					</Text>
				)}
				<SheetButton
					label={t('field.createAsset.submit')}
					variant="primary"
					onPress={submit}
					submitting={createMine.isPending}
					disabled={name.trim() === '' || !chosenTypeId}
				/>
			</View>
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	form: { gap: spacing[4], marginTop: spacing[2] },
	field: { gap: spacing[2] },
	label: { fontSize: fontSize.sm, color: colors.foreground },
	input: {
		borderWidth: 1,
		borderColor: colors.inputBorder,
		borderRadius: radius.md,
		paddingHorizontal: 14,
		minHeight: 52,
		fontSize: fontSize.base,
		color: colors.foreground,
		backgroundColor: colors.background,
	},
	select: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
	selectText: { flex: 1, fontSize: fontSize.base, color: colors.foreground },
	feedback: { fontSize: fontSize.sm, color: colors.dangerText },
}))
