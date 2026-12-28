import { useMutation } from '@tanstack/react-query'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

import type { TeamRow } from './rows'

export function DeleteTeamDialog({
	team,
	operationId,
	onOpenChange,
}: {
	team: TeamRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const invalidateTeams = useInvalidateOnSuccess(trpc.team.list.queryKey({ operationId }))
	// The server nulls `assets.team_id` of the deleted Team's Moyens (FK set null):
	// refetch them too, or their cached `teamId` points at a Team that no longer exists.
	const invalidateAssets = useInvalidateOnSuccess(trpc.asset.list.queryKey({ operationId }))

	const deleteTeam = useMutation(
		trpc.team.delete.mutationOptions({
			onSuccess: () => {
				invalidateTeams()
				invalidateAssets()
				onOpenChange(false)
			},
		}),
	)

	return (
		<ConfirmDeleteDialog
			open={!!team}
			onOpenChange={onOpenChange}
			name={team?.name ?? ''}
			isPending={deleteTeam.isPending}
			error={deleteTeam.error}
			onConfirm={() => team && deleteTeam.mutate({ id: team.id })}
		/>
	)
}
