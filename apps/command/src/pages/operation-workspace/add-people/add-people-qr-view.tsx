import { buildOperationJoinLinkUrl } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Maximize, Printer } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MutationErrorText } from '@/components/mutation-error-text'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTRPC } from '@/lib/trpc'

import type { JoinLinkRow } from '../dialogs'
import { JoinLinkFullscreen } from '../dialogs/join-link-fullscreen'
import { JoinLinkPrintSheet } from '../dialogs/join-link-print-sheet'
import { useJoinLinkQrImage } from '../dialogs/join-link-qr'
import { type JoinLinkChoice, findReusableJoinLink } from './add-people-rules'

// (capture 14) — the QR code for the current role, Organization and box: an
// active link with the same choices is shown again, otherwise one is created. A link
// revoked elsewhere while shown is not replaced on its own.
export function AddPeopleQrView({
	operationId,
	operationName,
	choice,
	organizationName,
}: {
	operationId: string
	operationName: string
	choice: JoinLinkChoice
	organizationName: string | null
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const listKey = trpc.operationJoinLink.list.queryKey({ operationId })
	const { data: links, isSuccess } = useQuery(
		trpc.operationJoinLink.list.queryOptions({ operationId }),
	)
	const create = useMutation(
		trpc.operationJoinLink.create.mutationOptions({ meta: { suppressErrorToast: true } }),
	)
	const choiceKey = `${choice.role}|${choice.organizationId}|${choice.attachToOrganization}`
	const [shown, setShown] = useState<{ key: string; link: JoinLinkRow } | null>(null)
	const creatingKey = useRef<string | null>(null)
	const match = links ? findReusableJoinLink(links, choice) : undefined

	function createLink() {
		creatingKey.current = choiceKey
		create.mutate(
			{
				operationId,
				role: choice.role,
				organizationId: choice.organizationId ?? undefined,
				attachToOrganization: choice.attachToOrganization,
			},
			{
				onSuccess: (link) => {
					queryClient.setQueryData(listKey, (current: JoinLinkRow[] | undefined) => [
						...(current ?? []),
						link,
					])
					setShown({ key: choiceKey, link })
				},
				onSettled: () => {
					creatingKey.current = null
				},
			},
		)
	}

	// biome-ignore lint/correctness/useExhaustiveDependencies: runs when the choices or the matching link change.
	useEffect(() => {
		if (!isSuccess || shown?.key === choiceKey || creatingKey.current === choiceKey) return
		if (match) setShown({ key: choiceKey, link: match })
		else createLink()
	}, [isSuccess, choiceKey, match?.id])

	const current = shown?.key === choiceKey ? shown.link : null
	const revoked = current !== null && !(links ?? []).some((link) => link.id === current.id)
	const joinUrl = current && !revoked ? buildOperationJoinLinkUrl(current.id) : null
	const qrImage = useJoinLinkQrImage(joinUrl)
	const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
	const [fullscreen, setFullscreen] = useState(false)
	const details = {
		operationName,
		organizationName,
		roleLabel: t('operationJoinLinks.ready.role', {
			role: t(`operationMembers.role.${choice.role}`),
		}),
	}

	function copy() {
		if (!joinUrl) return
		navigator.clipboard.writeText(joinUrl).then(
			() => setCopyState('copied'),
			() => setCopyState('failed'),
		)
	}

	if (revoked) {
		return (
			<div className="flex flex-col items-start gap-3 px-5 py-4">
				<output className="block text-sm">{t('workspace.addPeople.qrRevoked')}</output>
				<Button disabled={create.isPending} onClick={createLink}>
					{t('workspace.addPeople.qrCreateNew')}
				</Button>
			</div>
		)
	}

	return (
		<div className="flex flex-col gap-3 px-5 py-3">
			<div className="flex gap-4">
				<div className="flex size-40 shrink-0 items-center justify-center rounded-lg border bg-white p-2">
					{qrImage && (
						<img
							src={qrImage}
							alt={t('operationJoinLinks.qrAlt')}
							className="size-full object-contain"
						/>
					)}
				</div>
				<div className="flex min-w-0 flex-1 flex-col gap-2">
					<p className="text-sm font-medium">{t('operationJoinLinks.ready.scan')}</p>
					<p className="text-xs text-muted-foreground">
						{t('operationJoinLinks.ready.validUntilClose')}
					</p>
					<div className="mt-auto flex flex-col gap-2">
						<Button variant="outline" disabled={!qrImage} onClick={() => setFullscreen(true)}>
							<Maximize />
							{t('operationJoinLinks.ready.fullscreen')}
						</Button>
						<Button variant="outline" disabled={!qrImage} onClick={() => window.print()}>
							<Printer />
							{t('operationJoinLinks.ready.print')}
						</Button>
					</div>
				</div>
			</div>
			<MutationErrorText error={create.error} />
			<Button disabled={!joinUrl} onClick={copy} aria-live="polite">
				<Link />
				{copyState === 'copied'
					? t('operationPublicLinks.linkCopied')
					: t('operationPublicLinks.copyLink')}
			</Button>
			{copyState === 'failed' && joinUrl && (
				<Input
					readOnly
					autoFocus
					value={joinUrl}
					aria-label={t('operationPublicLinks.copyLink')}
					onFocus={(event) => event.currentTarget.select()}
				/>
			)}
			{qrImage && <JoinLinkPrintSheet qrImage={qrImage} details={details} />}
			{fullscreen && qrImage && (
				<JoinLinkFullscreen
					qrImage={qrImage}
					details={details}
					onClose={() => setFullscreen(false)}
				/>
			)}
		</div>
	)
}
