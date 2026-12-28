import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

// The default once a delay is actually wanted — long enough
// that toggling the lock on doesn't itself relock the phone mid-gesture, short
// enough to mean something. Purely a UI starting point: an Admin can change it
// immediately after enabling.
const DEFAULT_APP_LOCK_DELAY_SECONDS = 30

type OrganizationRow = RouterOutputs['organization']['get']

// The first Politique d'Organisation's admin
// screen. Admin-only, deliberately narrower than the rest of this page's
// EDITOR/ADMIN gate (`useEditEntityDialog`'s form has no client-side role
// check at all today, relying on the server FORBIDDEN) — this arbitrage
// belongs to the responsable de traitement alone, so an Éditeur sees the
// control but cannot touch it.
export function AppLockCard({ organization }: { organization: NonNullable<OrganizationRow> }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const isAdmin = organization.myRole === 'ADMIN'

	const updateAppLockPolicy = useMutation(
		trpc.organization.updateAppLockPolicy.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({
					queryKey: trpc.organization.get.queryKey({ id: organization.id }),
				})
			},
		}),
	)

	const enabled = organization.appLockDelaySeconds !== null
	const disabled = !isAdmin || updateAppLockPolicy.isPending

	// The usual `radiusDraft` pattern — a free-text draft committed on blur, clamped
	// to non-negative, re-seeded whenever the persisted value changes.
	const [delayDraft, setDelayDraft] = useState(
		String(organization.appLockDelaySeconds ?? DEFAULT_APP_LOCK_DELAY_SECONDS),
	)
	useEffect(() => {
		if (organization.appLockDelaySeconds !== null) {
			setDelayDraft(String(organization.appLockDelaySeconds))
		}
	}, [organization.appLockDelaySeconds])

	function commitDelay() {
		const parsed = Number.parseInt(delayDraft, 10)
		const clamped = Number.isNaN(parsed)
			? (organization.appLockDelaySeconds ?? 0)
			: Math.max(0, parsed)
		if (clamped !== organization.appLockDelaySeconds) {
			updateAppLockPolicy.mutate({ id: organization.id, appLockDelaySeconds: clamped })
		}
		setDelayDraft(String(clamped))
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>{t('organizations.appLock.title')}</CardTitle>
				<CardDescription>{t('organizations.appLock.description')}</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col divide-y divide-border">
				<div className="flex items-start justify-between gap-4 py-3.5 first:pt-0">
					<span className="text-sm font-medium">{t('organizations.appLock.enabledLabel')}</span>
					<Switch
						checked={enabled}
						disabled={disabled}
						aria-label={t('organizations.appLock.enabledLabel')}
						onCheckedChange={(checked) =>
							updateAppLockPolicy.mutate({
								id: organization.id,
								appLockDelaySeconds: checked ? DEFAULT_APP_LOCK_DELAY_SECONDS : null,
							})
						}
					/>
				</div>
				{enabled && (
					<div className="flex items-start justify-between gap-4 py-3.5">
						<span className="text-sm font-medium">{t('organizations.appLock.delayLabel')}</span>
						<div className="flex shrink-0 items-center gap-1.5">
							<Input
								type="number"
								min={0}
								value={delayDraft}
								disabled={disabled}
								aria-label={t('organizations.appLock.delayLabel')}
								onChange={(event) => setDelayDraft(event.target.value)}
								onBlur={commitDelay}
								className="w-24"
							/>
							<span className="text-xs text-muted-foreground">
								{t('organizations.appLock.secondsUnit')}
							</span>
						</div>
					</div>
				)}
				{!isAdmin && (
					<p className="py-3.5 text-xs text-muted-foreground">{t('common.insufficientRole')}</p>
				)}
			</CardContent>
		</Card>
	)
}
