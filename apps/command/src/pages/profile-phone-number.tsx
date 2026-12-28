import type { UpdateMyPhoneNumberInput } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { AccountRows } from '@/components/account-section'
import { PhoneNumberField } from '@/components/phone-number-field'
import { SwitchSettingRow } from '@/components/setting-row'
import { Button } from '@/components/ui/button'
import { useTRPC } from '@/lib/trpc'

// (screen 24 of docs/design-refs/2322-sms): « Mon numéro » and « Partager
// mon numéro », both optional and off by default. Shown once one of the person's Operations
// has « SMS entre équipiers » on, or while a number is filled, so it can always be removed.
export function MyPhoneNumberCard() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { data: mine } = useQuery(trpc.account.phoneNumber.queryOptions())
	const { data: offered } = useQuery(trpc.account.phoneNumberOffered.queryOptions())
	const update = useMutation(
		trpc.account.updatePhoneNumber.mutationOptions({
			meta: { suppressErrorToast: true },
			onSuccess: (saved) => queryClient.setQueryData(trpc.account.phoneNumber.queryKey(), saved),
		}),
	)
	if (!mine || (!offered && !mine.phoneNumber)) return null

	const save = (change: UpdateMyPhoneNumberInput) => update.mutateAsync(change)
	const label = (key: string) => t(`profile.phone.${key}`)

	return (
		<AccountRows>
			<div className="flex flex-col gap-1.5 px-5 py-3.5">
				<PhoneNumberField
					label={label('label')}
					value={mine.phoneNumber}
					disabled={false}
					onSave={(phoneNumber) => save({ phoneNumber })}
				/>
				<p className="text-sm text-muted-foreground">{label('hint')}</p>
			</div>
			<div className="flex flex-col px-5 pb-3.5">
				<SwitchSettingRow
					label={label('share')}
					description={label('shareDescription')}
					checked={mine.shared}
					disabled={!mine.phoneNumber}
					onSave={(shared) => save({ shared })}
				/>
				<p className="border-t pt-3 text-sm text-muted-foreground">{label('shareVisibility')}</p>
			</div>
			{mine.phoneNumber && (
				<div className="px-5 py-3.5">
					<Button
						variant="outline"
						size="sm"
						disabled={update.isPending}
						onClick={() =>
							save({ phoneNumber: null }).catch(() => toast.error(t('common.setting.notSaved')))
						}
					>
						{label('remove')}
					</Button>
				</div>
			)}
		</AccountRows>
	)
}
