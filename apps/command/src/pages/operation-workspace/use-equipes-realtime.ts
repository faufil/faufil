import { useSubscription } from '@trpc/tanstack-react-query'

import { useTRPC } from '@/lib/trpc'

import { usePeopleEvents } from './add-people/use-people-events'
import { usePausedSinceEvents } from './asset-sheet/asset-sheet-pause-destination'

export function useEquipesRealtime({
	operationId,
	invalidateAssets,
	invalidateTeams,
	invalidateAssignments,
}: {
	operationId: string
	invalidateAssets: () => void
	invalidateTeams: () => void
	invalidateAssignments: () => void
}) {
	const trpc = useTRPC()
	const onPeopleEvent = usePeopleEvents(operationId)
	const onPausedSinceEvent = usePausedSinceEvents(operationId)
	// The generic realtime channel carries another session's changes, on top of
	// the mutations' own invalidations (shared query cache). `asset.position.updated` is
	// ignored: the map's subscription writes it into `position.listCurrent`.
	useSubscription(
		trpc.realtime.subscribe.subscriptionOptions(
			{ operationId },
			{
				onData: (event) => {
					onPeopleEvent(event)
					onPausedSinceEvent(event)
					switch (event.type) {
						case 'asset.created':
						case 'asset.updated':
						case 'asset.deleted':
							invalidateAssets()
							break
						case 'team.created':
						case 'team.updated':
						case 'team.deleted':
							invalidateTeams()
							break
						case 'assignment.changed':
							// createTemporaryAssetForUser also creates an Asset: refresh both rosters.
							invalidateAssignments()
							invalidateAssets()
							break
					}
				},
			},
		),
	)
}
