import {
	DEFAULT_ORGANIZATION_PROVISIONING_INVITE_EXPIRY_DAYS,
	type OrganizationTier,
	TRIAL_MAX_PARTICIPANTS,
	TRIAL_MAX_STORAGE_BYTES,
	TRIAL_OPERATION_DURATION_MS,
	organizationTierSchema,
} from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useTRPC } from '@/lib/trpc'

const EXPIRY_DAYS = [7, DEFAULT_ORGANIZATION_PROVISIONING_INVITE_EXPIRY_DAYS, 30] as const
const emailSchema = z.string().trim().email()

// (mockup admin-04) — « Inviter une Organisation »: the person who opens the
// link creates their Organization and becomes its Admin. Opened from the
// header button or from `?create=true` (the « À traiter » card's « Renvoyer », which
// also pre-fills the email and the Palier).
export function OrgInviteDialog({
	open,
	onOpenChange,
	defaultEmail,
	defaultTier,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	defaultEmail?: string
	defaultTier?: OrganizationTier
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [email, setEmail] = useState('')
	const [tier, setTier] = useState<OrganizationTier>('FREE')
	const [days, setDays] = useState<number>(DEFAULT_ORGANIZATION_PROVISIONING_INVITE_EXPIRY_DAYS)
	const [sendEmail, setSendEmail] = useState(true)
	const [emailError, setEmailError] = useState(false)
	const create = useMutation(
		trpc.organizationProvisioningInvite.create.mutationOptions({
			onSuccess: () => {
				onOpenChange(false)
				void queryClient.invalidateQueries({
					queryKey: trpc.organizationProvisioningInvite.list.queryKey(),
				})
			},
		}),
	)
	const { reset } = create

	// Each opening starts from the pre-filled values, not from the last attempt.
	useEffect(() => {
		if (!open) return
		setEmail(defaultEmail ?? '')
		setTier(defaultTier ?? 'FREE')
		setDays(DEFAULT_ORGANIZATION_PROVISIONING_INVITE_EXPIRY_DAYS)
		setSendEmail(true)
		setEmailError(false)
		reset()
	}, [open, defaultEmail, defaultTier, reset])

	function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		const parsed = emailSchema.safeParse(email)
		setEmailError(!parsed.success)
		if (parsed.success) create.mutate({ email: parsed.data, tier, expiresInDays: days, sendEmail })
	}

	const key = 'instanceAdmin.orgInvites.dialog'
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t(`${key}.title`)}</DialogTitle>
					<DialogDescription>{t(`${key}.description`)}</DialogDescription>
				</DialogHeader>
				<form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
					<FormField
						id="org-invite-email"
						label={t(`${key}.emailLabel`)}
						error={emailError ? t(`${key}.emailInvalid`) : undefined}
					>
						<Input
							id="org-invite-email"
							type="email"
							value={email}
							onChange={(event) => setEmail(event.target.value)}
							placeholder={t(`${key}.emailPlaceholder`)}
							aria-invalid={emailError || undefined}
							aria-describedby={emailError ? 'org-invite-email-error' : undefined}
						/>
					</FormField>
					<FormField
						id="org-invite-tier"
						label={t(`${key}.tierLabel`)}
						description={
							tier === 'TRIAL'
								? t(`${key}.trialHelp`, {
										hours: TRIAL_OPERATION_DURATION_MS / 3_600_000,
										participants: TRIAL_MAX_PARTICIPANTS,
										megabytes: TRIAL_MAX_STORAGE_BYTES / 1024 / 1024,
									})
								: undefined
						}
					>
						<Select
							id="org-invite-tier"
							value={tier}
							onChange={(event) => setTier(organizationTierSchema.parse(event.target.value))}
						>
							{(['TRIAL', 'FREE', 'PAID'] as const).map((option) => (
								<option key={option} value={option}>
									{t(`instanceAdmin.organizations.tier.${option}`)}
								</option>
							))}
						</Select>
					</FormField>
					<FormField id="org-invite-expires" label={t(`${key}.expiresLabel`)}>
						<Select
							id="org-invite-expires"
							value={String(days)}
							onChange={(event) => setDays(Number(event.target.value))}
							className="w-56"
						>
							{EXPIRY_DAYS.map((option) => (
								<option key={option} value={option}>
									{t(`${key}.expiresDays`, { days: option })}
								</option>
							))}
						</Select>
					</FormField>
					<label className="flex items-center gap-2 text-sm" htmlFor="org-invite-send-email">
						<input
							id="org-invite-send-email"
							type="checkbox"
							className="size-4 accent-primary"
							checked={sendEmail}
							onChange={(event) => setSendEmail(event.target.checked)}
						/>
						{t(`${key}.sendEmailLabel`)}
					</label>
					{create.isError && (
						<p role="alert" className="text-sm text-destructive">
							{t('common.mutationError')}
						</p>
					)}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							{t('common.cancel')}
						</Button>
						<Button type="submit" disabled={create.isPending}>
							{t(`${key}.submit`)}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
