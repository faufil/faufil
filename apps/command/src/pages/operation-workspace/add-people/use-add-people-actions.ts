import type { OperationRole } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'

import { type ActionOutcome, classifyActionError } from './action-error'
import type { PersonRow, RowAction, RowStatus } from './person-rows'

export interface AddPeopleSettings {
	role: OperationRole
	organizationId: string | null
	attachToOrganization: boolean
}

type Outcome = ActionOutcome | 'done' | 'busy'

// The window's actions, held by the Pilotage panel: closing the window stops
// nothing, and reopening it finds the lines in progress and the failures. Leaving
// Pilotage unmounts the panel and forgets them. Errors stay on their line
// (`suppressErrorToast`), never in a second message at the bottom of the screen.
export function useAddPeopleActions({
	operationId,
	onForbidden,
}: {
	operationId: string
	onForbidden: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [statuses, setStatuses] = useState<ReadonlyMap<string, RowStatus>>(new Map())
	const [announcement, setAnnouncement] = useState('')
	const [query, setQuery] = useState('')
	const inFlight = useRef(new Set<string>())
	const forbidden = useRef(onForbidden)
	forbidden.current = onForbidden

	const meta = { suppressErrorToast: true }
	const addExisting = useMutation(trpc.operationMember.addExisting.mutationOptions({ meta }))
	const createInvitation = useMutation(trpc.operationInvitation.create.mutationOptions({ meta }))
	const resendInvitation = useMutation(trpc.operationInvitation.resend.mutationOptions({ meta }))
	const cancelInvitation = useMutation(trpc.operationInvitation.cancel.mutationOptions({ meta }))
	const assign = useMutation(trpc.assignment.assign.mutationOptions({ meta }))
	const createTemporaryAsset = useMutation(
		trpc.assignment.createTemporaryAssetForUser.mutationOptions({ meta }),
	)

	function invalidate(...keys: readonly unknown[][]) {
		for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey })
	}
	const people = () =>
		invalidate(
			trpc.operationMember.list.queryKey({ operationId }),
			trpc.operationInvitation.list.queryKey({ operationId }),
		)

	function setStatus(key: string, status: RowStatus | null) {
		setStatuses((current) => {
			const next = new Map(current)
			if (status) next.set(key, status)
			else next.delete(key)
			return next
		})
	}

	function settle(row: PersonRow, action: RowAction, outcome: ActionOutcome): ActionOutcome {
		if (outcome === 'stale' || outcome === 'forbidden') setStatus(row.key, null)
		else setStatus(row.key, { state: 'failed', reason: outcome, retry: action })
		if (outcome === 'forbidden') forbidden.current()
		else if (outcome !== 'stale') setAnnouncement(t(`workspace.addPeople.failed.${outcome}`))
		return outcome
	}

	function request(row: PersonRow, action: RowAction, settings: AddPeopleSettings) {
		if (action === 'add') {
			return addExisting.mutateAsync({ operationId, userId: row.userId ?? '', role: settings.role })
		}
		if (action === 'resend') return resendInvitation.mutateAsync({ id: row.invitationId ?? '' })
		return createInvitation.mutateAsync({
			operationId,
			email: row.email ?? '',
			role: settings.role,
			organizationId: settings.organizationId ?? undefined,
			attachToOrganization: settings.attachToOrganization,
		})
	}

	async function perform(
		row: PersonRow,
		action: RowAction,
		settings: AddPeopleSettings,
	): Promise<Outcome> {
		// One request per line: a double click or a second Enter sends nothing more.
		if (inFlight.current.has(row.key)) return 'busy'
		inFlight.current.add(row.key)
		setStatus(row.key, { state: 'pending', verb: action === 'add' ? 'add' : 'send' })
		try {
			await request(row, action, settings)
			setStatus(row.key, null)
			setAnnouncement(t(`workspace.addPeople.done.${action}`, { name: row.title }))
			return 'done'
		} catch (error) {
			return settle(row, action, classifyActionError(error))
		} finally {
			inFlight.current.delete(row.key)
			people()
		}
	}

	// A list: one call per person, one after the other. A failure does not stop the
	// next ones, except the trial limit: the remaining counted lines take its message.
	async function performAll(
		items: { row: PersonRow; action: RowAction }[],
		settings: AddPeopleSettings,
	) {
		for (const [index, item] of items.entries()) {
			const outcome = await perform(item.row, item.action, settings)
			if (outcome === 'forbidden') return
			if (outcome === 'trialLimit' && settings.role !== 'OBSERVER') {
				for (const rest of items.slice(index + 1)) {
					setStatus(rest.row.key, { state: 'failed', reason: 'trialLimit', retry: rest.action })
				}
				return
			}
		}
	}

	async function cancel(row: PersonRow) {
		try {
			await cancelInvitation.mutateAsync({ id: row.invitationId ?? '' })
			setAnnouncement(t('workspace.addPeople.done.cancel', { name: row.title }))
		} catch (error) {
			const outcome = classifyActionError(error)
			if (outcome === 'forbidden') forbidden.current()
			else if (outcome !== 'stale') setAnnouncement(t(`workspace.addPeople.failed.${outcome}`))
		} finally {
			people()
		}
	}

	// « Affecter »: `null` once done, `stale` when the Moyen was deleted meanwhile.
	async function assignTo(
		userId: string,
		target: { assetId: string } | { organizationId: string },
	): Promise<ActionOutcome | null> {
		try {
			if ('assetId' in target) {
				await assign.mutateAsync({ operationId, userId, assetId: target.assetId })
			} else {
				const { organizationId } = target
				await createTemporaryAsset.mutateAsync({
					operationId,
					organizationId,
					userId,
					teamId: null,
				})
			}
			setAnnouncement(t('workspace.addPeople.done.assign'))
			return null
		} catch (error) {
			const outcome = classifyActionError(error)
			if (outcome === 'forbidden') forbidden.current()
			return outcome
		} finally {
			invalidate(
				trpc.assignment.listActive.queryKey({ operationId }),
				trpc.asset.list.queryKey({ operationId }),
			)
		}
	}

	return { statuses, announcement, query, setQuery, perform, performAll, cancel, assignTo }
}

export type AddPeopleActions = ReturnType<typeof useAddPeopleActions>
