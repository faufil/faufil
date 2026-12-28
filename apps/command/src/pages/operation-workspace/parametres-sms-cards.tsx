import { TEAM_SMS_NAME_MAX_LENGTH, type TeamSmsSettings } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { PhoneNumberField } from '@/components/phone-number-field'
import { SwitchSettingRow } from '@/components/setting-row'
import { TextSettingField } from '@/components/text-setting-field'
import { Card, CardContent } from '@/components/ui/card'
import { useTRPC } from '@/lib/trpc'

// Empty saves as no name: the App Terrain then shows the number alone.
const nameSchema = z.string().trim().max(TEAM_SMS_NAME_MAX_LENGTH)

// « Numéro pour les SMS de l'équipe » and « SMS entre
// équipiers », in SOS et solo. The server lets only an Admin read them (`sms.teamSettings`), so
// nobody else sees these cards: read-only for an Admin of a closed Operation. The number's fields
// only exist once the setting is on.
export function TeamSmsCards({
	operationId,
	disabled,
}: { operationId: string; disabled: boolean }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const queryKey = trpc.sms.teamSettings.queryKey({ operationId })
	const { data: settings } = useQuery(trpc.sms.teamSettings.queryOptions({ operationId }))
	const update = useMutation(
		trpc.sms.updateTeamSettings.mutationOptions({
			meta: { suppressErrorToast: true },
			onSuccess: (saved) => queryClient.setQueryData(queryKey, saved),
		}),
	)
	if (!settings) return null

	const save = (patch: Partial<TeamSmsSettings>) => update.mutateAsync({ operationId, ...patch })
	const label = (key: string) => t(`workspace.parametres.alerts.${key}`)

	return (
		<>
			<Card className="py-0">
				<CardContent className="flex flex-col divide-y divide-border">
					<SwitchSettingRow
						label={label('teamSms')}
						description={label('teamSmsDescription')}
						checked={settings.enabled}
						disabled={disabled}
						onSave={(enabled) => save({ enabled })}
					/>
					{settings.enabled && (
						<div className="flex flex-col gap-4 py-3.5 sm:flex-row">
							<PhoneNumberField
								className="sm:w-80"
								label={label('teamSmsNumber')}
								value={settings.number}
								disabled={disabled}
								onSave={(number) => save({ number })}
							/>
							<TextSettingField
								className="flex-1"
								inputClassName="h-10"
								label={label('teamSmsName')}
								value={settings.name ?? ''}
								schema={nameSchema}
								disabled={disabled}
								onSave={(name) => save({ name: name === '' ? null : name })}
							/>
						</div>
					)}
				</CardContent>
			</Card>
			<Card className="py-0">
				<CardContent>
					<SwitchSettingRow
						label={label('teammateSms')}
						description={label('teammateSmsDescription')}
						checked={settings.teammatesEnabled}
						disabled={disabled}
						onSave={(teammatesEnabled) => save({ teammatesEnabled })}
					/>
				</CardContent>
			</Card>
		</>
	)
}
