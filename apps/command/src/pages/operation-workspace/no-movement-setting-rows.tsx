import { soloNoMovementMinutesSchema } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { NumberSettingRow, SwitchSettingRow } from '@/components/setting-row'

import type { OperationRow } from './dialogs'

// The Field app measures motion but does not report it yet, so no Immobilité
// Alerte can open. Hide the setting until it does; the server and stored values are unchanged.
export const NO_MOVEMENT_DETECTION_AVAILABLE = false

type NoMovementPatch = Partial<
	Pick<OperationRow, 'soloNoMovementEnabled' | 'soloNoMovementMinutes'>
>

interface NoMovementSettingRowsProps {
	operation: OperationRow
	disabled: boolean
	save: (patch: NoMovementPatch) => Promise<unknown>
}

// Off by default; its delay only exists once it is on.
export function NoMovementSettingRows({ operation, disabled, save }: NoMovementSettingRowsProps) {
	const { t } = useTranslation()
	const label = (key: string) => t(`workspace.parametres.alerts.${key}`)
	return (
		<>
			<SwitchSettingRow
				label={label('soloNoMovement')}
				description={label('soloNoMovementDescription')}
				checked={operation.soloNoMovementEnabled}
				disabled={disabled}
				onSave={(soloNoMovementEnabled) => save({ soloNoMovementEnabled })}
			/>
			{operation.soloNoMovementEnabled && (
				<NumberSettingRow
					label={label('soloNoMovementMinutes')}
					value={operation.soloNoMovementMinutes}
					schema={soloNoMovementMinutesSchema}
					unit={label('unit.minutes')}
					disabled={disabled}
					onSave={(soloNoMovementMinutes) => save({ soloNoMovementMinutes })}
				/>
			)}
		</>
	)
}
