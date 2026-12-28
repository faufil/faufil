import { ORGANIZATION_BLOCK_REASON_MAX_LENGTH, type OrganizationTier } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { useTRPC } from '@/lib/trpc'

const key = 'instanceAdmin.organizations.detail.block'

interface BlockTarget {
	id: string
	name: string
	tier: OrganizationTier
	blockedAt: Date | string | null
}

// Block a `TRIAL` Organization after an abuse report, or unblock it at
// any Palier. The reason goes to the Registre d'instance; members never see it.
export function BlockOrganizationButton({ organization }: { organization: BlockTarget }) {
	if (organization.blockedAt) return <UnblockButton organization={organization} />
	if (organization.tier !== 'TRIAL') return null
	return <BlockButton organization={organization} />
}

export function BlockedNotice({ blockedAt }: { blockedAt: Date | string }) {
	const { t, i18n } = useTranslation()
	const date = new Date(blockedAt).toLocaleDateString(i18n.language, { dateStyle: 'long' })
	return (
		<Alert variant="destructive" className="flex items-center gap-2">
			<Ban className="size-4 shrink-0" aria-hidden />
			{t(`${key}.blockedOn`, { date })}
		</Alert>
	)
}

function useGesture(gesture: 'blockOrganization' | 'unblockOrganization', onDone: () => void) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	return useMutation(
		trpc.instanceAdmin[gesture].mutationOptions({
			onSuccess: () => {
				onDone()
				void queryClient.invalidateQueries({
					queryKey: trpc.instanceAdmin.getOrganization.queryKey(),
				})
			},
		}),
	)
}

function BlockButton({ organization }: { organization: BlockTarget }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const [open, setOpen] = useState(false)
	const block = useGesture('blockOrganization', () => setOpen(false))
	const { data: warnings } = useQuery(
		trpc.instanceAdmin.getOrganizationBlockWarnings.queryOptions(
			{ organizationId: organization.id },
			{ enabled: open },
		),
	)
	return (
		<ReasonDialog
			open={open}
			onOpenChange={(value) => {
				setOpen(value)
				if (value) block.reset()
			}}
			trigger={t(`${key}.block`)}
			title={t(`${key}.blockTitle`, { name: organization.name })}
			confirm={t(`${key}.blockConfirm`)}
			destructive
			pending={block.isPending}
			error={block.isError ? t(`${key}.blockError`) : undefined}
			onSubmit={(reason) => block.mutate({ organizationId: organization.id, reason })}
		>
			<p>
				{t(`${key}.${warnings?.openOperations ? 'closes' : 'closesNone'}`, {
					count: warnings?.openOperations,
				})}
			</p>
			{warnings && warnings.soloOutings + warnings.alerts > 0 && (
				<Alert variant="warning">
					{[
						warnings.soloOutings > 0 && t(`${key}.soloOutings`, { count: warnings.soloOutings }),
						warnings.alerts > 0 && t(`${key}.alerts`, { count: warnings.alerts }),
					]
						.filter(Boolean)
						.join(' ')}
				</Alert>
			)}
		</ReasonDialog>
	)
}

function UnblockButton({ organization }: { organization: BlockTarget }) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	const unblock = useGesture('unblockOrganization', () => setOpen(false))
	return (
		<ReasonDialog
			open={open}
			onOpenChange={(value) => {
				setOpen(value)
				if (value) unblock.reset()
			}}
			trigger={t(`${key}.unblock`)}
			title={t(`${key}.unblockTitle`, { name: organization.name })}
			confirm={t(`${key}.unblock`)}
			pending={unblock.isPending}
			error={unblock.isError ? t(`${key}.unblockError`) : undefined}
			onSubmit={(reason) => unblock.mutate({ organizationId: organization.id, reason })}
		>
			<p>{t(`${key}.reopens`)}</p>
		</ReasonDialog>
	)
}

interface ReasonDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	trigger: string
	title: string
	confirm: string
	destructive?: boolean
	pending: boolean
	error: string | undefined
	onSubmit: (reason: string) => void
	children: ReactNode
}

function ReasonDialog(props: ReasonDialogProps) {
	const { t } = useTranslation()
	const [reason, setReason] = useState('')
	const variant = props.destructive ? 'destructive' : 'default'
	return (
		<>
			<Button
				variant={props.destructive ? 'destructive' : 'outline'}
				onClick={() => {
					setReason('')
					props.onOpenChange(true)
				}}
			>
				{props.trigger}
			</Button>
			<Dialog open={props.open} onOpenChange={props.onOpenChange}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{props.title}</DialogTitle>
					</DialogHeader>
					<form
						className="flex flex-col gap-4 text-sm"
						onSubmit={(event) => {
							event.preventDefault()
							props.onSubmit(reason.trim())
						}}
					>
						{props.children}
						<FormField
							id="organization-block-reason"
							label={t(`${key}.reason`)}
							error={props.error}
						>
							<Textarea
								id="organization-block-reason"
								rows={3}
								required
								maxLength={ORGANIZATION_BLOCK_REASON_MAX_LENGTH}
								value={reason}
								onChange={(event) => setReason(event.target.value)}
							/>
						</FormField>
						<DialogFooter>
							<Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
								{t('common.cancel')}
							</Button>
							<Button type="submit" variant={variant} disabled={props.pending || !reason.trim()}>
								{props.confirm}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
		</>
	)
}
