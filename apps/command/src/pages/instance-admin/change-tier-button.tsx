import { type OrganizationTier, organizationTierSchema } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Select } from '@/components/ui/select'
import { useTRPC } from '@/lib/trpc'

// A button and its window (mockup admin-03): change an Organization's
// Palier. The server writes the change to the Registre d'instance.
export function ChangeTierButton({
	organizationId,
	tier,
}: {
	organizationId: string
	tier: OrganizationTier
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [open, setOpen] = useState(false)
	const [next, setNext] = useState(tier)
	const setTier = useMutation(
		trpc.instanceAdmin.setOrganizationTier.mutationOptions({
			onSuccess: () => {
				setOpen(false)
				void queryClient.invalidateQueries({
					queryKey: trpc.instanceAdmin.getOrganization.queryKey(),
				})
			},
		}),
	)
	const key = 'instanceAdmin.organizations.detail'

	function onOpenChange(value: boolean) {
		setOpen(value)
		if (value) {
			setNext(tier)
			setTier.reset()
		}
	}

	return (
		<>
			<Button variant="outline" onClick={() => onOpenChange(true)}>
				{t(`${key}.changeTier`)}
			</Button>
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{t(`${key}.changeTier`)}</DialogTitle>
					</DialogHeader>
					<form
						className="flex flex-col gap-4"
						onSubmit={(event) => {
							event.preventDefault()
							if (next === tier) setOpen(false)
							else setTier.mutate({ organizationId, tier: next })
						}}
					>
						<FormField
							id="organization-tier"
							label={t(`${key}.tierLabel`)}
							error={setTier.isError ? t(`${key}.changeTierError`) : undefined}
						>
							<Select
								id="organization-tier"
								value={next}
								onChange={(event) => setNext(organizationTierSchema.parse(event.target.value))}
							>
								{(['TRIAL', 'FREE', 'PAID'] as const).map((option) => (
									<option key={option} value={option}>
										{t(`instanceAdmin.organizations.tier.${option}`)}
									</option>
								))}
							</Select>
						</FormField>
						<DialogFooter>
							<Button type="button" variant="outline" onClick={() => setOpen(false)}>
								{t('common.cancel')}
							</Button>
							<Button type="submit" disabled={setTier.isPending}>
								{t(`${key}.save`)}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
		</>
	)
}
