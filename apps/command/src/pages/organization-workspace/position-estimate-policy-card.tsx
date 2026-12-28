import {
	POSITION_ESTIMATE_DEFAULT_MINUTES,
	type PositionEstimatePolicy,
	positionEstimatePolicySchema,
} from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { NumberSettingRow } from '@/components/setting-row'
import { Card, CardContent } from '@/components/ui/card'
import { useTRPC } from '@/lib/trpc'

// How long the map estimates the position of a Moyen that stopped
// answering, in the Operations this Organisation owns. `null` shows as the default. The rows
// follow the common rules of a setting (setting-row.tsx): nothing is sent until a value
// changes, and a value outside the bounds stays in the field with the reason under it.

type Field = keyof PositionEstimatePolicy

const ROWS: { field: Field; profile: 'vehicle' | 'pedestrian'; labelKey: string }[] = [
	{ field: 'estimateVehicleMinutes', profile: 'vehicle', labelKey: 'vehicles' },
	{ field: 'estimatePedestrianMinutes', profile: 'pedestrian', labelKey: 'pedestrians' },
]

export function PositionEstimatePolicyCard({
	organizationId,
	canEdit,
}: {
	organizationId: string
	canEdit: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const policyQuery = trpc.organization.positionEstimatePolicy.queryOptions({ id: organizationId })
	const { data: policy } = useQuery(policyQuery)

	const update = useMutation(
		trpc.organization.updatePositionEstimatePolicy.mutationOptions({
			meta: { suppressErrorToast: true },
			onSuccess: (saved) => {
				queryClient.setQueryData(policyQuery.queryKey, saved)
				queryClient.invalidateQueries({ queryKey: trpc.position.estimateMinutes.queryKey() })
			},
		}),
	)

	if (!policy) return null

	return (
		<Card className="py-0">
			<CardContent className="divide-y">
				{ROWS.map(({ field, profile, labelKey }, index) => (
					<NumberSettingRow
						key={field}
						label={t(`organizations.positionEstimate.${labelKey}`)}
						description={index === 0 ? t('organizations.positionEstimate.description') : undefined}
						value={policy[field] ?? POSITION_ESTIMATE_DEFAULT_MINUTES[profile]}
						schema={positionEstimatePolicySchema.shape[field].unwrap()}
						unit={t('organizations.positionEstimate.minutesUnit')}
						disabled={!canEdit}
						onSave={(minutes) => {
							// The default is stored as `null`, as « Réinitialiser » used to do.
							const value = minutes === POSITION_ESTIMATE_DEFAULT_MINUTES[profile] ? null : minutes
							return update.mutateAsync({ id: organizationId, ...policy, [field]: value })
						}}
					/>
				))}
			</CardContent>
		</Card>
	)
}
