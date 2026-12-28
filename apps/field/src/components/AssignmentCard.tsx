import type { AssetStatusCode } from '@faufil/domain'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { resolveAssetStatusLabel } from '../lib/asset-status-label'
import type { CrewPerson } from '../lib/crew-stack'
import { meStatusDescription } from '../lib/me-status-description'
import type { RouterOutputs } from '../lib/trpc'
import { radius, spacing, themedStyles, useTheme } from '../theme'
import { ChangeAssetRow } from './ChangeAssetRow'
import { MeAssetHead } from './MeAssetHead'
import { StatusDrawer, type StatusRow } from './StatusDrawer'
import { StatusHeroCard } from './StatusHeroCard'

type Assignment = NonNullable<RouterOutputs['assignment']['myCurrent']>

interface Props {
	operationId: string
	assignment: Assignment
	crew: readonly CrewPerson[] // Everyone on the Moyen, themself included
	canChangeAsset: boolean
	statuses: StatusRow[] | undefined
	hasDestination: boolean // a destination card below: the status goes without a description
	rows?: ReactNode // Position and « Partir en solo », above « Changer de moyen »
	disabled: boolean
	onSelectStatusId: (statusId: string) => void
	onSetStatusByCode: (code: AssetStatusCode) => void
}

// The one Moi card (maquette 01–04): the Moyen (Type icon ringed in the status color,
// name, « Type · Équipe », the crew from two), its status, « Changer de moyen » when allowed.
export function AssignmentCard({
	operationId,
	assignment,
	crew,
	canChangeAsset,
	statuses,
	hasDestination,
	rows,
	disabled,
	onSelectStatusId,
	onSetStatusByCode,
}: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const [drawerVisible, setDrawerVisible] = useState(false)

	const currentStatus = statuses?.find((status) => status.id === assignment.assetStatusId) ?? null
	const currentCode = currentStatus?.code ?? null
	const statusColor = currentStatus?.color ?? colors.mutedForeground

	return (
		<>
			<View style={styles.card}>
				<MeAssetHead assignment={assignment} crew={crew} statusColor={statusColor} />
				{currentStatus && (
					<View style={styles.statusWrap}>
						<StatusHeroCard
							label={resolveAssetStatusLabel(t, currentStatus)}
							color={statusColor}
							code={currentCode}
							description={meStatusDescription(t, currentCode, hasDestination)}
							disabled={disabled}
							onOpenDrawer={() => setDrawerVisible(true)}
							onResume={() => onSetStatusByCode('available')}
							onSetAvailable={() => onSetStatusByCode('available')}
						/>
					</View>
				)}
				{rows}
				{canChangeAsset && <ChangeAssetRow operationId={operationId} />}
			</View>
			<StatusDrawer
				visible={drawerVisible}
				onClose={() => setDrawerVisible(false)}
				statuses={statuses ?? []}
				currentCode={currentCode}
				disabled={disabled}
				onSelectStatusId={onSelectStatusId}
				onConfirmOutOfService={() => onSetStatusByCode('out_of_service')}
			/>
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	card: {
		width: '100%',
		backgroundColor: colors.card,
		borderRadius: radius.xl,
		borderWidth: 1,
		borderColor: colors.border,
		overflow: 'hidden',
	},
	statusWrap: { paddingHorizontal: spacing[3], paddingBottom: spacing[3] },
}))
