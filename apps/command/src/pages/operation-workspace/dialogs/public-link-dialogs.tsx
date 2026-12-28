// The Operation Public Link admin block: create/copy/rotate/
// revoke a demo link, plus its consultation telemetry. Deliberately its own
// file and its own block in parametres-membres-section.tsx, distinct from
// join-link-dialogs.tsx above (two entry points into an
// Operation are two screens, so an Admin revoking one never forgets the
// other). Departs from CreateJoinLinkDialog in three ways the ADR spells
// out: Admin-only (no role/organization picker — every visitor shares the
// one OBSERVER service account the server provisions), a `rotate` action
// Join Link has no equivalent for, and no disabled-button-with-tooltip for a
// non-Admin (see PublicLinkCreateGate below).
import { createOperationPublicLinkInputSchema } from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CreateEntityDialog } from '@/components/create-entity-dialog'
import { FormField } from '@/components/form-field'
import { MutationErrorText } from '@/components/mutation-error-text'
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCreateEntityDialog } from '@/hooks/use-create-entity-dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { guardOpenChangeWhilePending } from '@/lib/dialog-pending-guard'
import { useTRPC } from '@/lib/trpc'

import type { PublicLinkRow } from './rows'

// The secret travels in the URL *fragment*, never the path, so it is
// never sent to any server, never logged, never in a Referer.
export function buildOperationPublicLinkUrl(operationId: string, secret: string): string {
	return `${window.location.origin}/p/${operationId}#${secret}`
}

export function CreatePublicLinkDialog({ operationId }: { operationId: string }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.operationPublicLink.list.queryKey({ operationId }))

	const createPublicLink = useMutation(
		trpc.operationPublicLink.create.mutationOptions({ onSuccess: invalidate }),
	)

	const { open, setOpen, register, errors, isSubmitting, onSubmit } = useCreateEntityDialog({
		schema: createOperationPublicLinkInputSchema,
		defaultValues: { operationId },
		mutation: createPublicLink,
	})

	return (
		<CreateEntityDialog
			open={open}
			onOpenChange={setOpen}
			label={t('operationPublicLinks.create')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
			triggerSize="sm"
		>
			<input type="hidden" {...register('operationId')} />
			<FormField
				id="public-link-label"
				label={t('operationPublicLinks.labelField')}
				error={errors.label?.message}
			>
				<Input
					id="public-link-label"
					placeholder={t('operationPublicLinks.labelPlaceholder')}
					{...register('label')}
				/>
			</FormField>
		</CreateEntityDialog>
	)
}

// RGAA: a disabled trigger never receives keyboard focus, so a
// keyboard/screen-reader user would never learn why it's refused. A non-Admin
// gets a permanent text line instead of a grayed-out button
// and an Admin on a REAL Operation gets a different, equally permanent line:
// a REAL Operation has no public link yet, and no setting here turns one on.
export function PublicLinkCreateGate({
	operationId,
	isOperationAdmin,
	operationIsTraining,
}: {
	operationId: string
	isOperationAdmin: boolean
	operationIsTraining: boolean
}) {
	const { t } = useTranslation()

	if (!isOperationAdmin) {
		return (
			<p className="text-sm text-muted-foreground">{t('operationPublicLinks.adminOnlyHint')}</p>
		)
	}
	if (!operationIsTraining) {
		return (
			<p className="text-sm text-muted-foreground">{t('operationPublicLinks.realOperationHint')}</p>
		)
	}
	return <CreatePublicLinkDialog operationId={operationId} />
}

function RotatePublicLinkDialog({
	link,
	onOpenChange,
	onConfirm,
	isPending,
	error,
}: {
	link: PublicLinkRow | null
	onOpenChange: (open: boolean) => void
	onConfirm: () => void
	isPending: boolean
	error?: unknown
}) {
	const { t } = useTranslation()

	return (
		<AlertDialog open={!!link} onOpenChange={guardOpenChangeWhilePending(isPending, onOpenChange)}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{t('operationPublicLinks.rotateConfirmTitle')}</AlertDialogTitle>
					<AlertDialogDescription>
						{t('operationPublicLinks.rotateConfirmDescription')}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<MutationErrorText error={error} />
				<AlertDialogFooter>
					<AlertDialogCancel disabled={isPending}>{t('common.cancel')}</AlertDialogCancel>
					<AlertDialogAction
						disabled={isPending}
						// Same dismiss-guard + error display as ConfirmDeleteDialog.
						onClick={(event) => {
							event.preventDefault()
							if (isPending) return
							onConfirm()
						}}
					>
						{t('operationPublicLinks.rotate')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}

function RevokePublicLinkDialog({
	link,
	onOpenChange,
	onConfirm,
	isPending,
	error,
}: {
	link: PublicLinkRow | null
	onOpenChange: (open: boolean) => void
	onConfirm: () => void
	isPending: boolean
	error?: unknown
}) {
	const { t } = useTranslation()

	return (
		<AlertDialog open={!!link} onOpenChange={guardOpenChangeWhilePending(isPending, onOpenChange)}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{t('operationPublicLinks.revokeConfirmTitle')}</AlertDialogTitle>
					<AlertDialogDescription>
						{t('operationPublicLinks.revokeConfirmDescription')}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<MutationErrorText error={error} />
				<AlertDialogFooter>
					<AlertDialogCancel disabled={isPending}>{t('common.cancel')}</AlertDialogCancel>
					<AlertDialogAction
						className={buttonVariants({ variant: 'destructive' })}
						disabled={isPending}
						// Same dismiss-guard + error display as ConfirmDeleteDialog.
						onClick={(event) => {
							event.preventDefault()
							if (isPending) return
							onConfirm()
						}}
					>
						{t('operationPublicLinks.revoke')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}

export function ActivePublicLinkRow({ link }: { link: PublicLinkRow }) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(
		trpc.operationPublicLink.list.queryKey({ operationId: link.operationId }),
	)
	const [copied, setCopied] = useState(false)
	const [rotating, setRotating] = useState(false)
	const [revoking, setRevoking] = useState(false)

	const rotate = useMutation(
		trpc.operationPublicLink.rotate.mutationOptions({
			onSuccess: () => {
				invalidate()
				setRotating(false)
			},
		}),
	)
	const revoke = useMutation(
		trpc.operationPublicLink.revoke.mutationOptions({
			onSuccess: () => {
				invalidate()
				setRevoking(false)
			},
		}),
	)

	function handleCopy() {
		if (!link.secret) return
		void navigator.clipboard
			.writeText(buildOperationPublicLinkUrl(link.operationId, link.secret))
			.then(() => {
				setCopied(true)
				setTimeout(() => setCopied(false), 2000)
			})
	}

	return (
		<>
			<div className="flex flex-col gap-1">
				<span className="font-medium">{link.label}</span>
				<span className="text-xs text-muted-foreground">
					{link.viewCount > 0
						? t('operationPublicLinks.viewCount', { count: link.viewCount })
						: t('operationPublicLinks.neverViewed')}
					{link.lastViewedAt && (
						<>
							{' '}
							· {t('operationPublicLinks.lastViewedAt')}:{' '}
							{new Date(link.lastViewedAt).toLocaleString(i18n.language)}
						</>
					)}
				</span>
				{link.createdByEmail && (
					<span className="text-xs text-muted-foreground">
						{t('operationPublicLinks.createdBy')}: {link.createdByEmail}
					</span>
				)}
			</div>
			<div className="flex items-center gap-2">
				<Button size="sm" variant="outline" disabled={!link.secret} onClick={handleCopy}>
					{copied ? t('operationPublicLinks.linkCopied') : t('operationPublicLinks.copyLink')}
				</Button>
				<Button size="sm" variant="outline" onClick={() => setRotating(true)}>
					{t('operationPublicLinks.rotate')}
				</Button>
				<Button size="sm" variant="outline" onClick={() => setRevoking(true)}>
					{t('operationPublicLinks.revoke')}
				</Button>
			</div>
			<RotatePublicLinkDialog
				link={rotating ? link : null}
				onOpenChange={(open) => !open && setRotating(false)}
				onConfirm={() => rotate.mutate({ id: link.id })}
				isPending={rotate.isPending}
				error={rotate.error}
			/>
			<RevokePublicLinkDialog
				link={revoking ? link : null}
				onOpenChange={(open) => !open && setRevoking(false)}
				onConfirm={() => revoke.mutate({ id: link.id })}
				isPending={revoke.isPending}
				error={revoke.error}
			/>
		</>
	)
}
