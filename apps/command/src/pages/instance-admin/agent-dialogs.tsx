import { useMutation } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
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
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import {
	AgentOrganizationsPicker,
	type OrganizationSelection,
	useAdminOrganizations,
	useJoinOrganizations,
} from './agent-organizations-picker'
import type { ConnectTarget } from './connect-agent-dialog'

const key = 'instanceAdmin.agents'
type Created = RouterOutputs['instanceAgent']['create']

// (mockup agents-15) — « Créer un agent »: its name, then the Organizations it enters
// right away. « Créer et brancher » hands over to the « Brancher » dialog with the key.
export function CreateAgentDialog({
	open,
	onOpenChange,
	onCreated,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	onCreated: (target: ConnectTarget) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const organizations = useAdminOrganizations()
	const join = useJoinOrganizations()
	const [name, setName] = useState('')
	const [selection, setSelection] = useState<OrganizationSelection>(new Map())
	const [joining, setJoining] = useState(false)
	const create = useMutation(trpc.instanceAgent.create.mutationOptions())
	const { reset } = create

	useEffect(() => {
		if (!open) return
		setName('')
		setSelection(new Map())
		reset()
	}, [open, reset])

	async function onSubmit(event: FormEvent) {
		event.preventDefault()
		const trimmed = name.trim()
		if (!trimmed || create.isPending || joining) return
		let created: Created
		try {
			created = await create.mutateAsync({ name: trimmed })
		} catch {
			return
		}
		setJoining(true)
		const { joined, failed } = await join(created.userId, organizations, selection)
		setJoining(false)
		onCreated({ ...created, organizations: joined, failedOrganizations: failed })
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{t(`${key}.create.title`)}</DialogTitle>
					<DialogDescription>{t(`${key}.create.description`)}</DialogDescription>
				</DialogHeader>
				<form className="flex flex-col gap-5" onSubmit={onSubmit}>
					<FormField
						id="agent-name"
						label={t(`${key}.create.nameLabel`)}
						description={t(`${key}.create.nameHint`)}
					>
						<Input
							id="agent-name"
							required
							maxLength={100}
							value={name}
							onChange={(event) => setName(event.target.value)}
							placeholder={t(`${key}.create.namePlaceholder`)}
						/>
					</FormField>
					<AgentOrganizationsPicker
						organizations={organizations}
						selection={selection}
						onChange={setSelection}
					/>
					{create.isError && (
						<p role="alert" className="text-sm text-destructive">
							{t(`${key}.create.error`)}
						</p>
					)}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							{t('common.cancel')}
						</Button>
						<Button type="submit" disabled={!name.trim() || create.isPending || joining}>
							<ArrowRight aria-hidden />
							{t(`${key}.create.submit`)}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}

export interface AgentRef {
	userId: string
	name: string
}

// « Ajouter à une Organisation », from the list or the fiche: the same picker,
// without the Organizations the Agent is already in.
export function JoinOrganizationsDialog({
	agent,
	memberOf,
	onClose,
	onJoined,
}: {
	agent: AgentRef | null
	memberOf: readonly string[]
	onClose: () => void
	onJoined: () => void
}) {
	const { t } = useTranslation()
	const organizations = useAdminOrganizations(memberOf)
	const join = useJoinOrganizations()
	const [selection, setSelection] = useState<OrganizationSelection>(new Map())
	const [pending, setPending] = useState(false)
	const [failed, setFailed] = useState<string[]>([])
	const agentUserId = agent?.userId

	useEffect(() => {
		if (!agentUserId) return
		setSelection(new Map())
		setFailed([])
	}, [agentUserId])

	async function onSubmit(event: FormEvent) {
		event.preventDefault()
		if (!agent || pending) return
		setPending(true)
		const result = await join(agent.userId, organizations, selection)
		setPending(false)
		onJoined()
		if (result.failed.length > 0) setFailed(result.failed)
		else onClose()
	}

	return (
		<Dialog open={agent !== null} onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{t(`${key}.join.title`, { name: agent?.name ?? '' })}</DialogTitle>
				</DialogHeader>
				<form className="flex flex-col gap-5" onSubmit={onSubmit}>
					<AgentOrganizationsPicker
						organizations={organizations}
						selection={selection}
						onChange={setSelection}
					/>
					{failed.length > 0 && (
						<p role="alert" className="text-sm text-destructive">
							{t(`${key}.connect.failedOrganizations`, { names: failed.join(', ') })}
						</p>
					)}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={onClose}>
							{t('common.cancel')}
						</Button>
						<Button type="submit" disabled={selection.size === 0 || pending}>
							{t(`${key}.join.submit`)}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}

export function RenameAgentDialog({
	agent,
	onClose,
	onRenamed,
}: {
	agent: AgentRef | null
	onClose: () => void
	onRenamed: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const [name, setName] = useState('')
	const rename = useMutation(
		trpc.instanceAgent.rename.mutationOptions({
			onSuccess: () => {
				onRenamed()
				onClose()
			},
		}),
	)
	const { reset } = rename
	const current = agent?.name

	useEffect(() => {
		if (current === undefined) return
		setName(current)
		reset()
	}, [current, reset])

	function onSubmit(event: FormEvent) {
		event.preventDefault()
		const trimmed = name.trim()
		if (agent && trimmed && !rename.isPending)
			rename.mutate({ agentUserId: agent.userId, name: trimmed })
	}

	return (
		<Dialog open={agent !== null} onOpenChange={(open) => !open && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t(`${key}.rename.title`)}</DialogTitle>
				</DialogHeader>
				<form className="flex flex-col gap-4" onSubmit={onSubmit}>
					<FormField
						id="agent-rename"
						label={t(`${key}.create.nameLabel`)}
						description={t(`${key}.create.nameHint`)}
					>
						<Input
							id="agent-rename"
							required
							maxLength={100}
							value={name}
							onChange={(event) => setName(event.target.value)}
						/>
					</FormField>
					{rename.isError && (
						<p role="alert" className="text-sm text-destructive">
							{t('common.mutationError')}
						</p>
					)}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={onClose}>
							{t('common.cancel')}
						</Button>
						<Button type="submit" disabled={!name.trim() || rename.isPending}>
							{t(`${key}.rename.submit`)}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}

export function DisableAgentDialog({
	agent,
	pending,
	isError,
	onClose,
	onConfirm,
}: {
	agent: AgentRef | null
	pending: boolean
	isError: boolean
	onClose: () => void
	onConfirm: (agent: AgentRef) => void
}) {
	const { t } = useTranslation()
	return (
		<AlertDialog open={agent !== null} onOpenChange={(open) => !open && onClose()}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						{t(`${key}.disableConfirmTitle`, { name: agent?.name ?? '' })}
					</AlertDialogTitle>
					<AlertDialogDescription>{t(`${key}.disableConfirmDescription`)}</AlertDialogDescription>
				</AlertDialogHeader>
				{isError ? <p className="text-sm text-destructive">{t('common.mutationError')}</p> : null}
				<AlertDialogFooter>
					<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
					<AlertDialogAction
						className={buttonVariants({ variant: 'destructive' })}
						disabled={pending}
						onClick={(event) => {
							event.preventDefault()
							if (!pending && agent) onConfirm(agent)
						}}
					>
						{t(`${key}.menu.disable`)}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
