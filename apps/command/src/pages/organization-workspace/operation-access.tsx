import type { OperationRole } from '@faufil/domain'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Settings, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { OperationSummary } from '@/components/operation-card'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog'
import { useTRPC } from '@/lib/trpc'
import { SelfPromoteForm } from '@/pages/operation-workspace/dialogs/self-promote'

// What a row of the Organization's list of Operations lets the caller do.
// `operation.list` shows every Operation of the Organization to all its Members,
// but opening one needs an Operation Role (`operation.get`), so a row only links
// to an Operation the caller has a role in.
// - `open`: they have a role, or `listMine` failed (the links stay as before).
// - `join`: no role, but an Organization Admin/Editor may give themselves one.
// - `none`: no role, plain Organization Member.
// - `pending`: `listMine` is still loading, nothing to click or say yet.
export type OperationAccess = 'open' | 'join' | 'none' | 'pending'

export type OperationRowAccess = {
	access: OperationAccess
	// The caller's role in this Operation, absent when they are not a member of it.
	myRole?: OperationRole
	organizationId: string
}

export function useOperationAccess(organizationId: string, canManage: boolean) {
	const trpc = useTRPC()
	const listMine = useQuery(trpc.operationMember.listMine.queryOptions())
	const roles = new Map(listMine.data?.map((m) => [m.operation.id, m.role]))
	return (operationId: string): OperationRowAccess => {
		const myRole = roles.get(operationId)
		const access: OperationAccess =
			myRole || listMine.isError
				? 'open'
				: listMine.isPending
					? 'pending'
					: canManage
						? 'join'
						: 'none'
		return { access, myRole, organizationId }
	}
}

// After a change to the Organization's Operations: the caller's roles are refreshed
// before the list, so a new row never shows up without its link.
export function useRefreshOperationList(organizationId: string) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	return async () => {
		await queryClient.invalidateQueries({ queryKey: trpc.operationMember.listMine.queryKey() })
		await queryClient.invalidateQueries({
			queryKey: trpc.operation.list.queryKey({ owningOrganizationId: organizationId }),
		})
	}
}

export function OperationActions({
	operation,
	access,
	organizationId,
}: { operation: OperationSummary } & Omit<OperationRowAccess, 'myRole'>) {
	const { t } = useTranslation()
	if (access === 'pending') return null
	if (access === 'none') {
		return (
			<span className="text-sm text-warm-600 dark:text-warm-300">
				{t('organizationWorkspace.operationsPage.notParticipating')}
			</span>
		)
	}
	if (access === 'join') {
		return <JoinOperationButton operation={operation} organizationId={organizationId} />
	}
	const settings = t('organizationWorkspace.operationsPage.settings', { name: operation.name })
	return (
		<Button variant="ghost" size="icon-sm" className="text-warm-600 dark:text-warm-300" asChild>
			<Link
				to="/operations/$operationId/parametres"
				params={{ operationId: operation.id }}
				aria-label={settings}
				title={settings}
			>
				<Settings />
			</Link>
		</Button>
	)
}

function JoinOperationButton({
	operation,
	organizationId,
}: { operation: OperationSummary; organizationId: string }) {
	const { t } = useTranslation()
	const navigate = useNavigate()
	const [open, setOpen] = useState(false)
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button variant="outline" size="sm" className="text-foreground">
					<UserPlus />
					{t('organizationWorkspace.operationsPage.join')}
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>
						{t('organizationWorkspace.operationsPage.joinTitle', { name: operation.name })}
					</DialogTitle>
				</DialogHeader>
				<SelfPromoteForm
					operationId={operation.id}
					organizationId={organizationId}
					onPromoted={() => {
						setOpen(false)
						navigate({ to: '/operations/$operationId', params: { operationId: operation.id } })
					}}
				/>
			</DialogContent>
		</Dialog>
	)
}
