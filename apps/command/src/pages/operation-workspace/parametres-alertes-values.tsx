import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { type ReadOnlyValue, ReadOnlyValues } from '@/components/read-only-values'
import { useTRPC } from '@/lib/trpc'

import type { OperationRow } from './dialogs'
import { NO_MOVEMENT_DETECTION_AVAILABLE } from './no-movement-setting-rows'

// SOS et solo for whoever may not change it (design-refs/2280, 06-operation-cloturee):
// the same settings in the same order as the editable cards, as values.
// `withResponders` false when the Responders card sits above, editable (an Éditeur).
type AlertSettingsValuesProps = { operation: OperationRow; withResponders?: boolean }

export function AlertSettingsValues({
	operation,
	withResponders = true,
}: AlertSettingsValuesProps) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: responders } = useQuery(
		trpc.operation.listAlertResponders.queryOptions({ operationId: operation.id }),
	)
	const label = (key: string) => t(`workspace.parametres.alerts.${key}`)
	const state = (on: boolean, feminine = false) =>
		t(`workspace.parametres.readValue.${on ? 'on' : 'off'}${feminine ? 'Feminine' : ''}`)
	const minutes = (value: number) => `${value} ${label('unit.minutes')}`

	const rows: ReadOnlyValue[] = []
	if (withResponders) {
		rows.push({
			label: label('respondersTitle'),
			value: responders?.length
				? responders.map((responder) => responder.name).join(', ')
				: t('workspace.parametres.readValue.none'),
		})
	}
	rows.push(
		{ label: label('sos'), value: state(operation.sosEnabled) },
		{ label: label('soloOuting'), value: state(operation.soloOutingEnabled, true) },
	)
	if (operation.soloOutingEnabled) {
		rows.push(
			{
				label: label('soloCheckInIntervalMinutes'),
				value: minutes(operation.soloCheckInIntervalMinutes),
			},
			{ label: label('soloGraceMinutes'), value: minutes(operation.soloGraceMinutes) },
			{ label: label('soloSignalLostMinutes'), value: minutes(operation.soloSignalLostMinutes) },
		)
		if (NO_MOVEMENT_DETECTION_AVAILABLE) {
			rows.push({ label: label('soloNoMovement'), value: state(operation.soloNoMovementEnabled) })
			if (operation.soloNoMovementEnabled) {
				rows.push({
					label: label('soloNoMovementMinutes'),
					value: minutes(operation.soloNoMovementMinutes),
				})
			}
		}
	}
	rows.push({
		label: label('batteryLowThresholdPercent'),
		value: `${operation.batteryLowThresholdPercent} ${label('unit.percent')}`,
	})
	return <ReadOnlyValues rows={rows} />
}
