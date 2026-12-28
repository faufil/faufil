import {
	soloCheckInIntervalMinutesSchema,
	soloGraceMinutesSchema,
	soloSignalLostMinutesSchema,
	updateOperationInputSchema,
} from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { NumberSettingRow, SwitchSettingRow } from '@/components/setting-row'
import { Card, CardContent } from '@/components/ui/card'
import { useTRPC } from '@/lib/trpc'

import type { MemberRow, OperationRow } from './dialogs'
import { NO_MOVEMENT_DETECTION_AVAILABLE, NoMovementSettingRows } from './no-movement-setting-rows'
import { AlertRespondersCard } from './parametres-alert-responders'
import { TeamSmsCards } from './parametres-sms-cards'
import { SoloTimeline } from './parametres-solo-timeline'

type NumberField =
	| 'soloCheckInIntervalMinutes'
	| 'soloGraceMinutes'
	| 'soloSignalLostMinutes'
	| 'soloNoMovementMinutes'
	| 'batteryLowThresholdPercent'
type OperationPatch = Partial<
	Pick<OperationRow, NumberField | 'sosEnabled' | 'soloOutingEnabled' | 'soloNoMovementEnabled'>
>

interface AlertCardsProps {
	operation: OperationRow
	members: MemberRow[]
}

// SOS et solo: the Responsables d'alerte first, then the SOS
// button, the team's SMS, the Sortie en solo with its delays drawn in order, and the battery level.
// Editable only: whoever may not change them reads parametres-alertes-values.tsx.
export function AlertSettingsCards({ operation, members }: AlertCardsProps) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const updateOperation = useMutation(
		trpc.operation.update.mutationOptions({
			meta: { suppressErrorToast: true },
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.operation.get.queryKey({ id: operation.id }),
				}),
		}),
	)
	const save = (patch: OperationPatch) =>
		updateOperation.mutateAsync({ id: operation.id, ...patch })
	const label = (key: string) => t(`workspace.parametres.alerts.${key}`)
	const numberRow = (field: NumberField, schema: z.ZodNumber, unit = label('unit.minutes')) => (
		<NumberSettingRow
			label={label(field)}
			value={operation[field]}
			schema={schema}
			unit={unit}
			disabled={false}
			onSave={(value) => save({ [field]: value })}
		/>
	)

	return (
		<>
			{/* SOS and Sortie en solo only show in the Field app during an active Operation. */}
			{operation.status !== 'ACTIVE' && (
				<p className="flex items-start gap-1.5 text-sm font-medium">
					<Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					{t('workspace.parametres.alerts.inactiveOperation')}
				</p>
			)}
			<AlertRespondersCard operationId={operation.id} members={members} disabled={false} />
			<Card className="py-0">
				<CardContent>
					<SwitchSettingRow
						label={label('sos')}
						description={label('sosDescription')}
						checked={operation.sosEnabled}
						disabled={false}
						onSave={(sosEnabled) => save({ sosEnabled })}
					/>
				</CardContent>
			</Card>
			<TeamSmsCards operationId={operation.id} disabled={false} />
			<Card className="py-0">
				<CardContent className="flex flex-col divide-y divide-border">
					<div className="flex flex-col gap-1 pb-3.5">
						<SwitchSettingRow
							label={label('soloOuting')}
							description={label('soloOutingDescription')}
							checked={operation.soloOutingEnabled}
							disabled={false}
							onSave={(soloOutingEnabled) => save({ soloOutingEnabled })}
							className="pb-0"
						/>
						{/* The delays only exist once the feature is on. */}
						{operation.soloOutingEnabled && <SoloTimeline operation={operation} />}
					</div>
					{operation.soloOutingEnabled && (
						<>
							{numberRow('soloCheckInIntervalMinutes', soloCheckInIntervalMinutesSchema)}
							{numberRow('soloGraceMinutes', soloGraceMinutesSchema)}
							{numberRow('soloSignalLostMinutes', soloSignalLostMinutesSchema)}
							{NO_MOVEMENT_DETECTION_AVAILABLE && (
								<NoMovementSettingRows operation={operation} disabled={false} save={save} />
							)}
						</>
					)}
				</CardContent>
			</Card>
			<Card className="py-0">
				<CardContent>
					{numberRow(
						'batteryLowThresholdPercent',
						updateOperationInputSchema.innerType().shape.batteryLowThresholdPercent.unwrap(),
						label('unit.percent'),
					)}
				</CardContent>
			</Card>
		</>
	)
}
